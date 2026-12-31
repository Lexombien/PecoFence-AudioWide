//! A transparent desktop surface per requested monitor, shared by both particle
//! layers. The original interactive fence stays in the ordinary layout.
use super::*;
use pecofence_platform::{desktop, monitors};
use pecofence_render::{DesktopWindowTarget, RenderStack};
use window::{Window, WindowBuilder, WindowClass, style};

#[derive(Default)]
pub(super) struct State {
    layers: RefCell<Vec<Layer>>,
}
struct Layer {
    name: String,
    page: Rc<WebFence>,
    _root: ContainerVisual,
    _target: DesktopWindowTarget,
    window: Window,
    _class: Rc<WindowClass>,
}
impl Layer {
    fn new(
        parent: &WebFence,
        env: &Environment,
        stack: &Rc<RenderStack>,
        info: &monitors::MonitorInfo,
    ) -> windows_core::Result<Self> {
        let class = WindowClass::shared("PecoFence.AudioWide.Particles")?;
        let weak = parent.me.clone();
        let name = info.device_name.clone();
        let device = name.clone();
        let window = WindowBuilder::new(&class)
            .title("AudioWide · Particles")
            .style(style::POPUP)
            .ex_style(
                style::EX_NOACTIVATE
                    | style::EX_TOOLWINDOW
                    | style::EX_TRANSPARENT
                    | style::EX_LAYERED
                    | style::EX_NOREDIRECTIONBITMAP,
            )
            .bounds(0, 0, 1, 1)
            .create(Box::new(move |hwnd, message, wparam, _| match message {
                msg::WM_MOUSEACTIVATE => Some(msg::MA_NOACTIVATE),
                msg::WM_NCHITTEST => Some(msg::HTTRANSPARENT),
                msg::WM_TIMER => {
                    if let Some(web) = weak.upgrade() {
                        let child = web.overlay.layers.try_borrow().ok().and_then(|layers| {
                            layers
                                .iter()
                                .find(|l| l.name == device)
                                .map(|l| l.page.clone())
                        });
                        if let Some(page) = child {
                            match wparam {
                                TIMER_WEB_READY => {
                                    window::kill_timer(hwnd, TIMER_WEB_READY);
                                    page.setup();
                                }
                                TIMER_WEB_INPUT => page.pass_mouse_through(),
                                1 => web.restack_particles(hwnd),
                                _ => {}
                            }
                        }
                    }
                    Some(0)
                }
                msg::WM_DESTROY => Some(0),
                _ => None,
            }))?;
        window::set_layered_alpha(window.hwnd(), 255);
        let target = stack.create_target(window.hwnd())?;
        let root = stack.compositor.create_container_visual();
        target.set_root(&root);
        let mut init = parent.init.clone();
        init["fence"]["particleDisplay"] = serde_json::json!(name);
        let page = WebFence::start(
            env,
            stack,
            window.hwnd(),
            parent.fence,
            parent.plugin.clone(),
            parent.queue.clone(),
            init,
            Some(format!("{}particles.html", parent.plugin.origin())),
            parent.post.clone(),
        );
        root.children().insert_at_top(&page.visual);
        window.set_timer(1, 400);
        Ok(Self {
            name,
            page,
            _root: root,
            _target: target,
            window,
            _class: class,
        })
    }
    fn place(&self, info: &monitors::MonitorInfo) {
        let r = info.bounds;
        let (w, h) = (r.right - r.left, r.bottom - r.top);
        let last = self.window.window_rect();
        if (last.left, last.top, last.right, last.bottom) != (r.left, r.top, r.right, r.bottom) {
            let _ = self.window.set_bounds(r.left, r.top, w, h);
        }
        self.page.set_bounds(0, 0, w, h, info.scale().into());
    }
}
fn selected(wants: &serde_json::Value, name: &str) -> bool {
    wants.as_array().is_some_and(|arr| {
        arr.iter()
            .take(2)
            .any(|v| v.as_str().is_some_and(|s| s == "all" || s == name))
    })
}
impl WebFence {
    pub(crate) fn is_particle_owner(&self) -> bool {
        self.init["fence"]["particleDisplay"].is_null()
    }
    pub(crate) fn particle_screens(
        &self,
        env: &Environment,
        stack: &Rc<RenderStack>,
        wants: &serde_json::Value,
    ) -> Result<serde_json::Value, String> {
        let mut monitors = monitors::enumerate();
        monitors.sort_by(|a, b| a.device_name.cmp(&b.device_name));
        let mut layers = self.overlay.layers.try_borrow_mut().map_err(|_| "Busy")?;
        layers.retain(|l| {
            self.shown.get()
                && selected(wants, &l.name)
                && monitors.iter().any(|m| m.device_name == l.name)
        });
        let mut result = Vec::new();
        for m in monitors {
            let r = m.bounds;
            let name = &m.device_name;
            if self.shown.get() && selected(wants, name) {
                if !layers.iter().any(|l| &l.name == name) {
                    let layer = Layer::new(self, env, stack, &m).map_err(|e| e.to_string())?;
                    layers.push(layer);
                }
                if let Some(layer) = layers.iter().find(|l| &l.name == name) {
                    layer.place(&m);
                    if !desktop::is_visible(layer.window.hwnd()) {
                        layer.window.show_no_activate();
                    }
                    self.restack_particles(layer.window.hwnd());
                }
            }
            result.push(serde_json::json!({"id":name,"primary":m.primary,"width":r.right-r.left,"height":r.bottom-r.top}));
        }
        Ok(serde_json::Value::Array(result))
    }
    pub(crate) fn particle_frame(&self, data: &serde_json::Value) {
        if let Ok(layers) = self.overlay.layers.try_borrow() {
            for layer in layers.iter() {
                layer.page.event("airFrame", data);
            }
        }
    }
    fn restack_particles(&self, hwnd: HWND) {
        if !self.shown.get() || !desktop::is_visible(self.hwnd) || desktop::is_cloaked(self.hwnd) {
            window::set_layered_alpha(hwnd, 0);
            return;
        }
        window::set_layered_alpha(hwnd, 255);
        let top = desktop::windows_of_class(crate::anchor::FENCE_CLASS)
            .into_iter()
            .find(|h| {
                desktop::window_pid(*h) == std::process::id()
                    && desktop::is_visible(*h)
                    && !desktop::is_cloaked(*h)
            })
            .unwrap_or(self.hwnd);
        let mut prev = desktop::window_above(top);
        while desktop::class_name(prev) == "PecoFence.AudioWide.Particles" {
            if prev == hwnd {
                return;
            }
            prev = desktop::window_above(prev);
        }
        let _ = desktop::insert_above(hwnd, top);
    }
    pub(super) fn stop_audio_overlay(&self) {
        if let Ok(mut layers) = self.overlay.layers.try_borrow_mut() {
            layers.clear();
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn each_layer_targets_one_monitor_or_all() {
        use serde_json::json;
        assert!(!selected(&json!(["frame", "frame"]), "A"));
        assert!(selected(&json!(["frame", "B"]), "B"));
        assert!(!selected(&json!(["frame", "B"]), "A"));
        assert!(selected(&json!(["A", "all"]), "B"));
        assert!(selected(&json!(["A", "B"]), "A"));
    }
}
