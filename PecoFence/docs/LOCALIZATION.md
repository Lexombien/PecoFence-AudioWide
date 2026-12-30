# Vietnamese and English edition

Settings → General → Display language switches live between Tiếng Việt (`vi`, the
default) and English (`en`). An older configuration with a missing language, a system
preference or a previously supported third language loads in Vietnamese. Existing
English preferences are retained. Only `vi` and `en` are saved.

The source strings are stable message identifiers. They are not an interface option.
Upstream release notes fall back to English. Windows and third-party extensions
may display text in other languages.

## Catalogs

`locales/*.json` use the original Simplified Chinese application message as a
stable key. Keep keys intact;
edit the value to improve a translation.

Native code uses `pecofence_core::i18n::text` and `i18n::format`. The settings page
uses the same catalog through `ui/i18n.js`. Catalogs and scripts are embedded into
the executable, so installation does not require copying a locale directory.

Numbered placeholders (`{0}`, `{1}`, etc.) may be reordered for grammar but must
be preserved. `%1` is a Windows drag-description insertion marker and must also
remain intact. Arguments are substituted once; braces inside a filename are literal.

Put a count, name or value inside its whole message (`tf("{0} 个栅栏", n)`) rather
than joining translated fragments, so every language controls word order and
inflection. When the same Chinese text needs two translations, prefix the key with a
context and U+0004, as in gettext: `"新建\x04文件夹"` is the singular New ▸ Folder
command, while `"文件夹"` stays the plural default fence name. Non-Chinese source text in the settings
page, such as a unit, names its message with `data-i18n="MB"`.

The page captures only its original static text for translation. Dynamic strings
must explicitly use `t()` or `tf()`. Do not translate arbitrary DOM text, user
filenames, rule names, snapshot names or fence titles.

Default group/rule names are localized when created. They are then saved as names
and are not rewritten by later language changes.

The same holds for the titles of new tool fences (便签, 时钟, and a plugin's fence, titled with
the plugin's name in the display language): a later language change leaves them as they are. A
plugin brings its own name, description, settings and texts in the languages it has
(`plugin.json`, its `main.js`); PecoFence picks the display language, another one of the same
family, English, or any, and tells the plugin the language (`pf.lang`, and the `lang` event when
it changes). The clock (时钟) writes the time and the date in the Windows region format, so their
language and the 12 or 24 hour time follow the Windows region setting, whatever display language
PecoFence uses. The three examples of 脚本栅栏 that 0.3.0 to 0.4.0 wrote (天气, GitHub 仓库动态 and
电脑状态, file names in the display language) are plugins now; files already written stay as
they are.

## Validation and adding a language

Run `python scripts/check-locales.py` and the core tests after any catalog edit.
The checker verifies source coverage and placeholder parity in every language.
The browser suite also switches through every language while retaining draft data.

To add a language, add its catalog, extend `Language`/`SUPPORTED` in
`crates/core/src/i18n.rs`, map the Windows language in `crates/platform/src/locale.rs`,
and update the settings selector and verification language lists.

Windows-owned dialogs, dates, file-type descriptions and third-party Explorer
menu entries are provided by Windows and retain the system's own language.
