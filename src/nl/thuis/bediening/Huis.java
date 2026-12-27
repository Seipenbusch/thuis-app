package nl.thuis.bediening;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import org.json.JSONArray;
import org.json.JSONObject;

/** Voert een knop van de widget uit in Home Assistant, zonder dat de app open hoeft. */
final class Huis {
    /** De inloggegevens zijn ingetrokken; opnieuw proberen op een ander adres heeft geen zin. */
    static final class Uitgelogd extends IOException { Uitgelogd() { super("Open Thuis en log opnieuw in"); } }

    private static String vraag(String u, String sleutel, String soort, String inhoud) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        try {
            c.setConnectTimeout(2500);
            c.setReadTimeout(6000);
            c.setInstanceFollowRedirects(false);
            if (sleutel != null) c.setRequestProperty("Authorization", "Bearer " + sleutel);
            if (inhoud != null) {
                byte[] b = inhoud.getBytes("UTF-8");
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", soort);
                c.setFixedLengthStreamingMode(b.length);
                OutputStream uit = c.getOutputStream();
                try { uit.write(b); } finally { uit.close(); }
            }
            int code = c.getResponseCode();
            if (sleutel == null && (code == 400 || code == 401 || code == 403)) throw new Uitgelogd();
            if (code != 200) throw new IOException("Code " + code);
            InputStream in = c.getInputStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0 && o.size() < 2000000; ) o.write(b, 0, n);
            return o.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    private static String inloggen(String basis, JSONObject g) throws Exception {
        String b = "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(g.getString("refresh"), "UTF-8") + "&client_id=" + URLEncoder.encode(g.getString("cid"), "UTF-8");
        return new JSONObject(vraag(basis + "/auth/token", null, "application/x-www-form-urlencoded", b)).getString("access_token");
    }

    private static void doe(String basis, String sleutel, String domein, String actie, JSONObject data) throws IOException {
        vraag(basis + "/api/services/" + domein + "/" + actie, sleutel, "application/json", data.toString());
    }

    static void voerUit(JSONObject g, int nummer) throws Exception {
        JSONObject k = g.getJSONArray("knoppen").getJSONObject(nummer);
        JSONArray urls = g.getJSONArray("urls");
        String basis = null, sleutel = null;
        IOException fout = new IOException("Home Assistant is niet bereikbaar");
        for (int i = 0; i < urls.length() && sleutel == null; i++) {
            basis = urls.getString(i);
            try { sleutel = inloggen(basis, g); }
            catch (Uitgelogd e) { throw e; }
            catch (IOException e) { /* probeer het volgende adres */ }
        }
        if (sleutel == null) throw fout;
        if (k.has("toggle")) {
            JSONArray l = k.getJSONArray("toggle");
            boolean aan = false;
            for (int i = 0; i < l.length() && !aan; i++) {
                try { aan = "on".equals(new JSONObject(vraag(basis + "/api/states/" + l.getString(i), sleutel, null, null)).optString("state")); }
                catch (IOException e) { /* deze lamp bestaat niet meer */ }
            }
            doe(basis, sleutel, "light", aan ? "turn_off" : "turn_on", new JSONObject().put("entity_id", l));
            return;
        }
        JSONArray c = k.getJSONArray("calls");
        int gelukt = 0;
        for (int i = 0; i < c.length(); i++) {
            JSONArray q = c.getJSONArray(i);
            try { doe(basis, sleutel, q.getString(0), q.getString(1), q.getJSONObject(2)); gelukt++; }
            catch (IOException e) { /* ga door met de rest */ }
        }
        if (gelukt == 0 && c.length() > 0) throw new IOException("Dat lukte niet");
    }

    private Huis() {}
}
