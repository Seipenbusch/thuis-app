package nl.thuis.bediening;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONArray;
import org.json.JSONObject;

/** Vraagt een Samsung-tv in het eigen netwerk welke apps erop staan. De tv geeft dit zonder inloggen. */
final class Tele {
    private static final String POORT = ":8001/api/v2/";

    static boolean thuisnet(String ip) {
        return ip.matches("(10|192\\.168|172\\.(1[6-9]|2\\d|3[01]))(\\.\\d{1,3}){2,3}") && ip.split("\\.").length == 4;
    }

    /** Geeft {code, tekst}. */
    private static String[] vraag(String u, String methode, int wacht) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        try {
            c.setConnectTimeout(wacht);
            c.setReadTimeout(Math.max(wacht, 3000));
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod(methode);
            int code = c.getResponseCode();
            InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            if (in != null) for (int n; (n = in.read(b)) > 0 && o.size() < 100000; ) o.write(b, 0, n);
            return new String[] { String.valueOf(code), o.toString("UTF-8") };
        } finally { c.disconnect(); }
    }

    private static void allemaal(List<Runnable> l, int tegelijk, int seconden) {
        ExecutorService p = Executors.newFixedThreadPool(tegelijk);
        for (Runnable r : l) p.execute(r);
        p.shutdown();
        try { p.awaitTermination(seconden, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        p.shutdownNow();
    }

    /** Zoekt Samsung-tv's in de eigen netwerken. */
    static JSONArray zoek() throws Exception {
        Set<String> netten = new TreeSet<String>();
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
            if (n.isUp() && !n.isLoopback() && !n.isPointToPoint())
                for (InetAddress a : Collections.list(n.getInetAddresses()))
                    if (a instanceof Inet4Address && thuisnet(a.getHostAddress())) netten.add(a.getHostAddress().replaceAll("\\d+$", ""));
        if (netten.isEmpty()) throw new IOException("Verbind dit toestel met je wifi");
        final List<JSONObject> uit = Collections.synchronizedList(new ArrayList<JSONObject>());
        List<Runnable> l = new ArrayList<Runnable>();
        for (String net : netten) for (int i = 1; i < 255; i++) {
            final String ip = net + i;
            l.add(new Runnable() { @Override public void run() {
                try {
                    JSONObject j = new JSONObject(vraag("http://" + ip + POORT, "GET", 1200)[1]), d = j.optJSONObject("device");
                    if (d != null && (d.optString("type").contains("Samsung") || d.has("modelName"))) uit.add(new JSONObject().put("ip", ip).put("naam", d.optString("name", "Samsung-tv")).put("mac", mac(d)));
                } catch (Exception e) { /* hier staat geen tv */ }
            } });
        }
        allemaal(l, 48, 25);
        return new JSONArray(new ArrayList<JSONObject>(uit));
    }

    /** Geeft per gevonden app of hij nu in beeld is. Apps die ontbreken, staan niet op de tv. */
    static JSONObject apps(final String ip, String[] ids) throws Exception {
        final JSONObject uit = new JSONObject();
        final AtomicInteger antwoord = new AtomicInteger();
        List<Runnable> l = new ArrayList<Runnable>();
        for (final String id : ids) {
            if (!id.matches("[0-9A-Za-z._-]{5,60}")) continue;
            l.add(new Runnable() { @Override public void run() {
                try {
                    String[] r = vraag("http://" + ip + POORT + "applications/" + id, "GET", 2500);
                    antwoord.incrementAndGet();
                    if (!r[0].equals("200")) return;
                    JSONObject j = new JSONObject(r[1]);
                    if (j.has("id") || j.has("running")) synchronized (uit) { uit.put(id, j.optBoolean("visible")); }
                } catch (Exception e) { /* telt niet mee */ }
            } });
        }
        allemaal(l, 6, 40);
        if (antwoord.get() == 0) throw new IOException("De tv antwoordt niet. Staat hij aan en zit dit toestel op dezelfde wifi?");
        synchronized (uit) { return new JSONObject(uit.toString()); }
    }

    static void open(String ip, String id) throws IOException {
        if (!id.matches("[0-9A-Za-z._-]{5,60}")) throw new IOException("Onbekende app");
        String[] r = vraag("http://" + ip + POORT + "applications/" + id, "POST", 4000);
        if (r[0].charAt(0) != '2') throw new IOException("De tv opent deze app niet");
    }

    /** Het mac-adres klopt alleen als de tv op wifi zit; met een kabel geeft de tv het verkeerde. */
    private static String mac(JSONObject d) { return d.optString("networkType").equals("wired") ? "" : d.optString("wifiMac"); }

    /** Zet een slapende tv aan met een Wake-on-LAN-bericht aan het eigen netwerk. */
    static int wek(String ip, String[] macs) throws IOException {
        Set<InetAddress> naar = new java.util.LinkedHashSet<InetAddress>();
        naar.add(InetAddress.getByAddress(new byte[] { -1, -1, -1, -1 }));
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
            if (n.isUp() && !n.isLoopback() && !n.isPointToPoint())
                for (java.net.InterfaceAddress a : n.getInterfaceAddresses()) if (a.getBroadcast() != null) naar.add(a.getBroadcast());
        if (thuisnet(ip)) naar.add(InetAddress.getByName(ip));
        int goed = 0;
        java.net.DatagramSocket s = new java.net.DatagramSocket();
        try {
            s.setBroadcast(true);
            for (String m : macs) {
                if (!m.matches("([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}")) continue;
                byte[] b = new byte[102];
                for (int i = 0; i < 6; i++) b[i] = -1;
                String[] d = m.split(":");
                for (int i = 6; i < 102; i++) b[i] = (byte) Integer.parseInt(d[i % 6], 16);
                for (InetAddress a : naar) for (int poort : new int[] { 9, 7 })
                    try { s.send(new java.net.DatagramPacket(b, b.length, a, poort)); goed++; } catch (IOException e) { /* dit net doet niet mee */ }
            }
        } finally { s.close(); }
        if (goed == 0) throw new IOException("Het bericht aan de tv is niet verstuurd. Zit dit toestel op je wifi?");
        return goed;
    }

    /** Eén ingang voor de webpagina. */
    static String doe(String wat, String ip, String ids) {
        try {
            if (wat.equals("zoek")) return new JSONObject().put("tvs", zoek()).toString();
            if (wat.equals("wek")) return new JSONObject().put("ok", wek(ip, ids.split(","))).toString();
            if (!thuisnet(ip)) throw new IOException("Dit is geen adres in je eigen netwerk");
            if (wat.equals("koppel")) return new JSONObject().put("sleutel", Toets.druk(ip, ids, "", 35000)).toString();
            if (wat.equals("aan")) return new JSONObject().put("sleutel", Toets.druk(ip, ids, "KEY_POWER", 6000)).toString();
            if (wat.equals("mac")) {
                JSONObject d = new JSONObject(vraag("http://" + ip + POORT, "GET", 2500)[1]).optJSONObject("device");
                return new JSONObject().put("mac", d == null ? "" : mac(d)).put("kabel", d != null && d.optString("networkType").equals("wired")).put("stand", d == null ? "" : d.optString("PowerState")).toString();
            }
            if (wat.equals("apps")) return new JSONObject().put("apps", apps(ip, ids.split(","))).toString();
            if (wat.equals("open")) { open(ip, ids); return "{\"ok\":true}"; }
            throw new IOException("Onbekend");
        } catch (Exception e) {
            String m = e instanceof java.net.SocketException || e instanceof java.net.SocketTimeoutException || e.getMessage() == null ? "De tv is niet bereikbaar" : e.getMessage();
            return "{\"fout\":" + JSONObject.quote(m) + "}";
        }
    }

    private Tele() {}
}
