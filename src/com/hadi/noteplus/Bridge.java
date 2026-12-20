package com.hadi.noteplus;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

public class Bridge {
    final MainActivity a;
    String pendingContent, pendingKind, pendingId;

    Bridge(MainActivity a) { this.a = a; }

    static String q(String s) { return JSONObject.quote(s == null ? "" : s); }

    @JavascriptInterface
    public String takeLaunch() {
        try {
            JSONObject o = new JSONObject();
            if (a.launchUri != null) o.put("uri", a.launchUri);
            if (a.launchText != null) o.put("text", a.launchText);
            a.launchUri = null; a.launchText = null;
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    @JavascriptInterface
    public void openFile() {
        a.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
            a.startActivityForResult(i, MainActivity.REQ_OPEN);
        });
    }

    @JavascriptInterface
    public void saveAs(String id, String name, String mime, String content, String kind) {
        pendingId = id; pendingContent = content; pendingKind = kind;
        a.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType(mime);
            i.putExtra(Intent.EXTRA_TITLE, name);
            a.startActivityForResult(i, MainActivity.REQ_CREATE);
        });
    }

    void onResult(int req, int res, Intent data) {
        if (res != android.app.Activity.RESULT_OK || data == null || data.getData() == null) {
            if (req == MainActivity.REQ_CREATE) a.js("window.onSaveCancelled&&window.onSaveCancelled(" + q(pendingId) + ")");
            pendingContent = null;
            return;
        }
        Uri u = data.getData();
        try { a.getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception ignored) {}
        if (req == MainActivity.REQ_OPEN) {
            a.js("window.onPicked(" + q(u.toString()) + ")");
        } else if (req == MainActivity.REQ_CREATE) {
            String err = "docx".equals(pendingKind) ? writeDocx(u, pendingContent) : "xlsx".equals(pendingKind) ? writeXlsx(u, pendingContent) : writeText(u, pendingContent);
            pendingContent = null;
            if (err == null) a.js("window.onSavedAs(" + q(pendingId) + "," + q(u.toString()) + "," + q(name(u)) + "," + q(pendingKind) + ")");
            else a.js("window.toastMsg(" + q("Save failed: " + err) + ")");
        }
    }

    @JavascriptInterface
    public String read(String uri) {
        try {
            Uri u = Uri.parse(uri);
            InputStream is = a.getContentResolver().openInputStream(u);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[65536]; int n;
            while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
            is.close();
            byte[] d = bo.toByteArray();
            String s;
            if (d.length >= 2 && (d[0] & 0xff) == 0xFF && (d[1] & 0xff) == 0xFE) s = new String(d, 2, d.length - 2, StandardCharsets.UTF_16LE);
            else if (d.length >= 2 && (d[0] & 0xff) == 0xFE && (d[1] & 0xff) == 0xFF) s = new String(d, 2, d.length - 2, StandardCharsets.UTF_16BE);
            else if (d.length >= 3 && (d[0] & 0xff) == 0xEF && (d[1] & 0xff) == 0xBB && (d[2] & 0xff) == 0xBF) s = new String(d, 3, d.length - 3, StandardCharsets.UTF_8);
            else s = new String(d, StandardCharsets.UTF_8);
            JSONObject o = new JSONObject();
            o.put("ok", true); o.put("text", s); o.put("name", name(u)); o.put("size", d.length);
            return o.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":" + q(String.valueOf(e.getMessage())) + "}";
        }
    }

    @JavascriptInterface
    public String write(String uri, String content) {
        String e = writeText(Uri.parse(uri), content);
        return e == null ? "ok" : e;
    }

    String writeText(Uri u, String content) {
        try {
            OutputStream os = a.getContentResolver().openOutputStream(u, "wt");
            os.write(content.getBytes(StandardCharsets.UTF_8));
            os.close();
            return null;
        } catch (Exception e) { return String.valueOf(e.getMessage()); }
    }

    String writeDocx(Uri u, String body) {
        try {
            OutputStream os = a.getContentResolver().openOutputStream(u, "wt");
            ZipOutputStream z = new ZipOutputStream(os);
            put(z, "[Content_Types].xml", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>");
            put(z, "_rels/.rels", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>");
            put(z, "word/document.xml", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>" + body + "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1134\" w:right=\"1134\" w:bottom=\"1134\" w:left=\"1134\"/></w:sectPr></w:body></w:document>");
            z.finish(); z.close();
            return null;
        } catch (Exception e) { return String.valueOf(e.getMessage()); }
    }

    static String xe(String s) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '&') b.append("&amp;"); else if (c == '<') b.append("&lt;"); else if (c == '>') b.append("&gt;"); else if (c == '"') b.append("&quot;");
            else if (c < 0x20 && c != '\t' && c != '\n' && c != '\r') continue; else b.append(c);
        }
        return b.toString();
    }

    static String col(int i) {
        StringBuilder b = new StringBuilder();
        i++;
        while (i > 0) { int m = (i - 1) % 26; b.insert(0, (char) ('A' + m)); i = (i - 1) / 26; }
        return b.toString();
    }

    // sheets JSON: [{"name":"Sheet1","rows":[["a","b"],["1","2"]]}]
    String writeXlsx(Uri u, String json) {
        try {
            org.json.JSONArray sheets = new org.json.JSONArray(json);
            OutputStream os = a.getContentResolver().openOutputStream(u, "wt");
            ZipOutputStream z = new ZipOutputStream(os);
            StringBuilder ct = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/>");
            StringBuilder wb = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets>");
            StringBuilder rels = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">");
            int n = Math.max(1, sheets.length());
            for (int si = 0; si < n; si++) {
                org.json.JSONObject sh = sheets.length() > 0 ? sheets.getJSONObject(si) : new org.json.JSONObject("{\"name\":\"Sheet1\",\"rows\":[]}");
                String name = sh.optString("name", "Sheet" + (si + 1)).replaceAll("[\\\\/?*\\[\\]:]", " ");
                if (name.length() > 31) name = name.substring(0, 31);
                org.json.JSONArray rows = sh.optJSONArray("rows");
                StringBuilder x = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>");
                for (int r = 0; rows != null && r < rows.length(); r++) {
                    org.json.JSONArray row = rows.optJSONArray(r);
                    x.append("<row r=\"").append(r + 1).append("\">");
                    for (int c = 0; row != null && c < row.length(); c++) {
                        String v = row.optString(c, "");
                        String ref = col(c) + (r + 1);
                        String st = r == 0 && rows.length() > 1 ? " s=\"1\"" : "";
                        if (r > 0 && v.matches("-?\\d{1,15}(\\.\\d+)?")) x.append("<c r=\"").append(ref).append("\"").append(st).append("><v>").append(v).append("</v></c>");
                        else if (!v.isEmpty()) x.append("<c r=\"").append(ref).append("\" t=\"inlineStr\"").append(st).append("><is><t xml:space=\"preserve\">").append(xe(v)).append("</t></is></c>");
                    }
                    x.append("</row>");
                }
                x.append("</sheetData></worksheet>");
                put(z, "xl/worksheets/sheet" + (si + 1) + ".xml", x.toString());
                ct.append("<Override PartName=\"/xl/worksheets/sheet").append(si + 1).append(".xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>");
                wb.append("<sheet name=\"").append(xe(name)).append("\" sheetId=\"").append(si + 1).append("\" r:id=\"rId").append(si + 1).append("\"/>");
                rels.append("<Relationship Id=\"rId").append(si + 1).append("\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet").append(si + 1).append(".xml\"/>");
            }
            rels.append("<Relationship Id=\"rIdS\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/></Relationships>");
            wb.append("</sheets></workbook>");
            ct.append("</Types>");
            put(z, "[Content_Types].xml", ct.toString());
            put(z, "_rels/.rels", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
            put(z, "xl/workbook.xml", wb.toString());
            put(z, "xl/_rels/workbook.xml.rels", rels.toString());
            put(z, "xl/styles.xml", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><fonts count=\"2\"><font><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><name val=\"Calibri\"/></font></fonts><fills count=\"2\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill></fills><borders count=\"1\"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs><cellXfs count=\"2\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/><xf numFmtId=\"0\" fontId=\"1\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\"/></cellXfs><cellStyles count=\"1\"><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles></styleSheet>");
            z.finish(); z.close();
            return null;
        } catch (Exception e) { return String.valueOf(e.getMessage()); }
    }

    static void put(ZipOutputStream z, String n, String s) throws Exception {
        z.putNextEntry(new ZipEntry(n));
        z.write(s.getBytes(StandardCharsets.UTF_8));
        z.closeEntry();
    }

    String name(Uri u) {
        String n = null;
        try (Cursor c = a.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) n = c.getString(0);
        } catch (Exception ignored) {}
        if (n == null) { n = u.getLastPathSegment(); if (n != null && n.contains("/")) n = n.substring(n.lastIndexOf('/') + 1); }
        return n == null ? "file.txt" : n;
    }

    @JavascriptInterface
    public void printPdf(String html, String title) { a.printHtml(html, title); }

    @JavascriptInterface
    public void share(String text, String title) {
        a.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, text);
            i.putExtra(Intent.EXTRA_SUBJECT, title);
            a.startActivity(Intent.createChooser(i, "Share"));
        });
    }

    @JavascriptInterface
    public void toast(String m) { a.runOnUiThread(() -> Toast.makeText(a, m, Toast.LENGTH_SHORT).show()); }

    @JavascriptInterface
    public void forget(String uri) {
        try { a.getContentResolver().releasePersistableUriPermission(Uri.parse(uri), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception ignored) {}
    }
}
