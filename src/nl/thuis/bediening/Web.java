package nl.thuis.bediening;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;

/** Vaste diensten buiten Home Assistant: Buienradar, stroomprijzen, luchtkwaliteit, Spotify en adressen zoeken. Andere adressen worden geweigerd. */
final class Web {
    static final int POORT = 8765;

    static boolean mag(String u, boolean post) {
        if (post) return u.equals("https://accounts.spotify.com/api/token");
        return u.matches("https://public\\.api\\.energyzero\\.nl/public/v1/prices\\?energyType=ENERGY_TYPE_ELECTRICITY&date=\\d{2}-\\d{2}-\\d{4}&interval=INTERVAL_HOUR") || u.matches("https://gpsgadget\\.buienradar\\.nl/data/raintext\\?lat=-?\\d{1,2}\\.\\d{1,4}&lon=-?\\d{1,3}\\.\\d{1,4}")
            || u.startsWith("https://api.spotify.com/v1/search?") || u.startsWith("https://api.spotify.com/v1/me/player/recently-played?")
            || u.matches("https://api\\.pdok\\.nl/bzk/locatieserver/search/v3_1/free\\?rows=4&q=[A-Za-z0-9%._~-]{1,700}") || u.matches("https://air-quality-api\\.open-meteo\\.com/v1/air-quality\\?latitude=-?\\d{1,2}\\.\\d{1,4}&longitude=-?\\d{1,3}\\.\\d{1,4}&current=european_aqi,pm2_5,pm10,birch_pollen,grass_pollen")
            || u.matches("https://nominatim\\.openstreetmap\\.org/search\\?format=jsonv2&limit=5&accept-language=nl&q=[A-Za-z0-9%._~-]{1,700}");
    }

    /** Geeft {code, tekst}. */
    static String[] haal(String u, String inhoud, String sleutel) throws IOException {
        boolean post = inhoud != null && !inhoud.isEmpty();
        if (!mag(u, post)) throw new IOException("Dit adres is niet toegestaan");
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        try {
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setInstanceFollowRedirects(false);
            if (u.startsWith("https://nominatim.")) c.setRequestProperty("User-Agent", "Thuis (github.com/Seipenbusch/thuis-app)");
            if (sleutel != null && !sleutel.isEmpty() && u.startsWith("https://api.spotify.com/")) c.setRequestProperty("Authorization", "Bearer " + sleutel);
            if (post) {
                byte[] b = inhoud.getBytes("UTF-8");
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
                c.setFixedLengthStreamingMode(b.length);
                OutputStream o = c.getOutputStream();
                try { o.write(b); } finally { o.close(); }
            }
            int code = c.getResponseCode();
            InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            if (in != null) for (int n; (n = in.read(b)) > 0 && o.size() < 3000000; ) o.write(b, 0, n);
            return new String[] { String.valueOf(code), o.toString("UTF-8") };
        } finally { c.disconnect(); }
    }

    /** Wacht hooguit vijf minuten tot de browser na het inloggen bij Spotify terugkomt. Alleen dit toestel zelf kan hier bij. */
    static String wachtOpInloggen(ServerSocket s) throws IOException {
        long tot = System.currentTimeMillis() + 300000;
        try {
            while (true) {
                int rest = (int) (tot - System.currentTimeMillis());
                if (rest <= 0) throw new SocketTimeoutException();
                s.setSoTimeout(rest);
                Socket k = s.accept();
                try {
                    k.setSoTimeout(5000);
                    String r = new BufferedReader(new InputStreamReader(k.getInputStream(), "UTF-8")).readLine();
                    boolean goed = r != null && r.startsWith("GET /thuis?");
                    byte[] b = ("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Thuis</title><body style='font:20px system-ui;padding:32px'>" + (goed ? "Klaar. Ga terug naar de app Thuis." : "Niet gevonden")).getBytes("UTF-8");
                    OutputStream o = k.getOutputStream();
                    o.write(("HTTP/1.1 " + (goed ? "200 OK" : "404 Not Found") + "\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
                    o.write(b);
                    o.flush();
                    if (goed) return r.substring(11, r.lastIndexOf(' ') > 11 ? r.lastIndexOf(' ') : r.length());
                } catch (IOException e) { /* afgebroken verbinding, wacht op de volgende */ }
                finally { k.close(); }
            }
        } finally { s.close(); }
    }

    static ServerSocket luister() throws IOException { return new ServerSocket(POORT, 4, InetAddress.getByName("127.0.0.1")); }

    private Web() {}
}
