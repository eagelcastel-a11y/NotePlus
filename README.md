# NotePlus

A simple, **ad-free**, **offline** notepad for Android, inspired by Notepad++.
It edits plain text, Markdown and source code, shows a live Markdown preview,
colors code (Python, Java and 30+ other languages), and saves or exports to many formats.

No ads. No tracking. No internet permission. Your files stay on your phone.

## Features

- **Tabs**: several files open at once; drafts are kept if the app is closed
- **Open and save any text file** through the Android file picker; "Open with" from file managers; recent files list
- **Markdown**: preview, split view (editor + preview), toolbar for bold, headings, lists, task lists, tables, links, code
- **Code coloring** while editing and in preview, with line numbers (Python, Java, JavaScript, Kotlin, C/C++, C#, HTML/XML, JSON, SQL, Shell, YAML, Go, Rust, PHP...)
- **Export**: TXT, MD, HTML, PDF, DOCX (Word), XLSX (Excel), CSV, TSV, JSON, RTF, XML, and **any other extension** you type
  - Tables (Markdown tables, or lines separated by tabs, commas or `|`) become real spreadsheet rows in XLSX/CSV/TSV/JSON/XML
  - CSV/TSV include a UTF-8 BOM so Excel shows non-Latin text (e.g. Persian) correctly
- **Easy reading**: big A− / A+ buttons, pinch-to-zoom text, default size slider (10–60 px, remembered), line spacing, fonts
- Themes: dark, light, sepia, high contrast
- Right-to-left text support (auto, LTR, RTL), including RTL paragraphs in DOCX export
- Find & replace (match case, replace all), undo/redo, word and character count
- **No autocomplete**: keyboard suggestions and spellcheck are off by default (can be turned on)

## Install

1. Download `NotePlus.apk` from the [Releases](../../releases) page. Every version tag (`v1.2.0`...) builds and publishes it automatically.
2. Open it on your phone and allow "Install unknown apps" for your browser or file manager when asked.

Requires Android 8.0 (API 26) or newer.

## Build from source

No Gradle needed. You need JDK 17+ and the Android SDK (`platforms;android-34` and any build-tools 34+).

```bash
export ANDROID_HOME=$HOME/Android/Sdk
./build.sh
# output: build/NotePlus.apk
```

`build.sh` creates a local signing key (`release.keystore`) the first time. Keep it: Android only
installs updates signed with the same key. To use your own key:

```bash
KEYSTORE=/path/my.keystore KS_PASS=secret KS_ALIAS=mykey ./build.sh
```

### GitHub Actions

Every push to `main` builds the APK (see `.github/workflows/build.yml`) and attaches it as an artifact.
For updatable builds, add repository secrets `KEYSTORE_BASE64` (output of `base64 -w0 release.keystore`),
`KS_PASS` and `KS_ALIAS`. Without them, each run is signed with a new throwaway key.

## Project structure

```
AndroidManifest.xml
build.sh                      build without Gradle
src/com/hadi/noteplus/
  MainActivity.java           WebView host, file intents, PDF printing
  Bridge.java                 file read/write, DOCX and XLSX writers
assets/www/
  index.html, style.css, app.js   the editor UI
  marked.min.js                   Markdown parser
  highlight.min.js, hljs-theme.css   code coloring
res/                          icon and app name
```

## Privacy

NotePlus requests no permissions. It only reads and writes files you pick in the Android file picker.

## License

MIT, see [LICENSE](LICENSE). Bundled libraries: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

## فارسی

NotePlus یک دفترچه یادداشت ساده، **بدون تبلیغ** و **آفلاین** برای اندروید است، الهام‌گرفته از Notepad++.
فایل‌های متنی، Markdown و کد را باز و ویرایش می‌کند، پیش‌نمایش Markdown دارد، کدهای پایتون و جاوا و زبان‌های دیگر را رنگی نشان می‌دهد،
و خروجی را به صورت TXT، MD، HTML، PDF، Word، Excel، CSV، JSON، RTF، XML یا هر پسوند دلخواه ذخیره می‌کند.
اندازه فونت با دکمه‌های بزرگ A− و A+ یا با دو انگشت به‌راحتی تغییر می‌کند و ذخیره می‌ماند. متن فارسی و راست‌به‌چپ پشتیبانی می‌شود.
برنامه هیچ مجوزی نمی‌خواهد و به اینترنت وصل نمی‌شود.
