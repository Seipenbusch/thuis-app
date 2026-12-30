package nl.thuis.bediening;

import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

/** Zoekt naar een nieuwere versie: eerst op Home Assistant, daarna op GitHub. */
final class Bron {
    static final class Update { int code; String naam = "", apk = "", tekst = ""; }

    static HttpURLConnection open(String u) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setRequestProperty("User-Agent", "Thuis");
        int s = c.getResponseCode();
        if (s == 404) throw new FileNotFoundException(u);
        if (s != 200) throw new IOException("Server gaf code " + s);
        return c;
    }

    static byte[] bytes(String u, int hoogstens) throws IOException {
        HttpURLConnection c = open(u);
        try {
            InputStream in = c.getInputStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) {
                o.write(b, 0, n);
                if (o.size() > hoogstens) throw new IOException("Antwoord is te groot");
            }
            return o.toByteArray();
        } finally { c.disconnect(); }
    }

    static String tekst(String u) throws IOException { return new String(bytes(u, 1000000), "UTF-8"); }

    private static boolean reis(String t) {
        try {
            org.json.JSONObject j = new org.json.JSONObject(t);
            return j.length() == 4 && j.has("name") && j.has("destination") && j.optString("origin").equals("zone.home") && j.optString("region").equals("eu");
        } catch (org.json.JSONException e) { return false; }
    }

    /** Bewaart of verwijdert een automatisering, of maakt de boodschappenlijst, in Home Assistant. Geeft {code, tekst}. */
    static String[] automatisering(String methode, String basis, String pad, String inhoud, String sleutel) throws IOException {
        boolean regel = pad.matches("/api/config/automation/config/thuis_[0-9a-z]+") && (methode.equals("POST") || methode.equals("DELETE"));
        boolean lijst = methode.equals("POST") && (pad.equals("/api/config/config_entries/flow") && inhoud.equals("{\"handler\":\"shopping_list\"}")
            || pad.equals("/api/config/config_entries/flow") && inhoud.equals("{\"handler\":\"waze_travel_time\"}")
            || pad.matches("/api/config/config_entries/flow/[0-9a-zA-Z]+") && (inhoud.equals("{}") || reis(inhoud)));
        if (!regel && !lijst)
            throw new IOException("Niet toegestaan");
        HttpURLConnection c = (HttpURLConnection) new URL(basis + pad).openConnection();
        try {
            c.setConnectTimeout(10000);
            c.setReadTimeout(20000);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod(methode);
            c.setRequestProperty("Authorization", "Bearer " + sleutel);
            if (methode.equals("POST")) {
                byte[] b = inhoud.getBytes("UTF-8");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                c.setFixedLengthStreamingMode(b.length);
                java.io.OutputStream uit = c.getOutputStream();
                try { uit.write(b); } finally { uit.close(); }
            }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            if (in != null) for (int n; (n = in.read(b)) > 0 && o.size() < 100000; ) o.write(b, 0, n);
            return new String[] { String.valueOf(code), o.toString("UTF-8") };
        } finally { c.disconnect(); }
    }

    /** 1.2 wordt 102, v2.0 wordt 200. */
    static int code(String tag) {
        String[] p = tag.replaceAll("^[^0-9]*", "").split("[^0-9]+");
        try { return Integer.parseInt(p[0]) * 100 + (p.length > 1 ? Integer.parseInt(p[1]) : 0); }
        catch (NumberFormatException e) { return 0; }
    }

    static Update server(String basis) throws Exception {
        JSONObject j = new JSONObject(tekst(basis + "/local/thuis/version.json?t=" + System.currentTimeMillis()));
        Update u = new Update();
        u.naam = j.getString("versionName");
        u.code = j.optInt("versionCode", code(u.naam));
        String bestand = j.getString("apk");
        if (!bestand.matches("[A-Za-z0-9._-]+\\.apk")) throw new IOException("Ongeldige bestandsnaam in version.json");
        u.apk = basis + "/local/thuis/" + bestand;
        u.tekst = j.optString("notes", "");
        return u;
    }

    static Update github(String repo) throws Exception {
        String t;
        try { t = tekst("https://api.github.com/repos/" + repo + "/releases/latest"); }
        catch (FileNotFoundException e) { throw e; }
        catch (IOException e) { return omweg(repo); } // GitHub laat per internetaansluiting maar 60 vragen per uur toe
        JSONObject j = new JSONObject(t);
        Update u = new Update();
        u.naam = j.getString("tag_name").replaceAll("^[vV]", "");
        u.code = code(u.naam);
        u.tekst = j.isNull("body") ? "" : j.optString("body", "");
        JSONArray a = j.getJSONArray("assets");
        for (int i = 0; i < a.length(); i++) {
            String link = a.getJSONObject(i).getString("browser_download_url");
            if (link.startsWith("https://github.com/") && link.endsWith(".apk")) { u.apk = link; return u; }
        }
        throw new IOException("In de laatste release zit geen APK");
    }

    /** De gewone webpagina verwijst door naar de nieuwste versie en kent die grens niet. */
    static Update omweg(String repo) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL("https://github.com/" + repo + "/releases/latest").openConnection();
        try {
            c.setConnectTimeout(10000);
            c.setReadTimeout(20000);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", "Thuis");
            int s = c.getResponseCode();
            if (s == 404) throw new FileNotFoundException(repo);
            return uitAdres(repo, c.getHeaderField("Location"));
        } finally { c.disconnect(); }
    }

    static Update uitAdres(String repo, String naar) throws IOException {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("https://github\\.com/[\\w.-]+/[\\w.-]+/releases/tag/(v?(\\d+\\.\\d+))").matcher(naar == null ? "" : naar);
        if (!m.matches()) throw new IOException("Geen versie gevonden");
        Update u = new Update();
        u.naam = m.group(2);
        u.code = code(u.naam);
        u.apk = "https://github.com/" + repo + "/releases/download/" + m.group(1) + "/Thuis-" + u.naam + ".apk";
        return u;
    }

    static Update zoek(String basis, String repo) throws Exception {
        Update beste = null;
        String fout = null;
        if (basis.length() > 0) {
            try { beste = server(basis); }
            catch (FileNotFoundException e) { /* er staat nog geen update klaar */ }
            catch (Exception e) { fout = "Zoeken op Home Assistant lukt niet"; }
        }
        if (repo.length() > 0) {
            try { Update g = github(repo); if (beste == null || g.code > beste.code) beste = g; }
            catch (FileNotFoundException e) { fout = "GitHub-repo niet gevonden, niet openbaar of nog zonder release"; }
            catch (Exception e) { fout = "GitHub is niet bereikbaar. Controleer je internet en probeer het zo nog eens"; }
        }
        if (beste == null && fout != null) throw new IOException(fout);
        return beste;
    }

    private Bron() {}
}
