package nl.thuis.bediening;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.SecureRandom;
import java.util.Collections;

/** Geeft het dagfilmpje in het eigen netwerk aan de tv. Eén bestand, een onraadbaar adres, en na een tijd stopt het vanzelf. */
final class Film {
    static final int GROOTST = 80000000;
    private static ByteArrayOutputStream bouw, bouwLus;
    private static byte[] film, lus; // eerst film, daarna een paar keer lus
    private static int keer = 0;
    private static String pad = "", soort = "";
    private static ServerSocket deur;
    private static int klanten = 0;

    static synchronized void begin() { bouw = new ByteArrayOutputStream(); bouwLus = new ByteArrayOutputStream(); }

    /** Een stuk erbij: van het begin, of van het deel dat zich herhaalt. */
    static synchronized void deel(byte[] b, boolean herhaal) throws IOException {
        if (bouw == null || bouw.size() + bouwLus.size() + b.length > GROOTST) { bouw = null; bouwLus = null; throw new IOException("Filmpje is te groot"); }
        (herhaal ? bouwLus : bouw).write(b, 0, b.length);
    }

    /** Zet het filmpje klaar en geeft het adres waarop de tv het kan ophalen. */
    static synchronized String klaar(String mime, String huis, int herhaal, int minuten) throws IOException {
        if (bouw == null || bouw.size() == 0) throw new IOException("Er is geen filmpje");
        if (!mime.matches("video/mp4|image/jpeg")) throw new IOException("Onbekend soort bestand");
        InetAddress hier = adres(huis);
        if (hier == null) throw new IOException("Dit toestel zit niet op je wifi");
        sluit();
        film = bouw.toByteArray();
        lus = bouwLus.toByteArray();
        keer = lus.length == 0 ? 0 : Math.max(0, herhaal);
        bouw = null;
        bouwLus = null;
        soort = mime;
        byte[] r = new byte[12];
        new SecureRandom().nextBytes(r);
        StringBuilder s = new StringBuilder("/");
        for (byte x : r) s.append(String.format("%02x", x & 255));
        pad = s + (mime.startsWith("video") ? "/dag.mp4" : "/dag.jpg");
        final ServerSocket d = new ServerSocket();
        d.setReuseAddress(true);
        d.bind(new InetSocketAddress(hier, 0));
        d.setSoTimeout((Math.max(5, Math.min(300, minuten)) + 15) * 60000); // daarna is het niet meer op te halen
        deur = d;
        Thread t = new Thread() { @Override public void run() { open(d); } };
        t.setDaemon(true);
        t.start();
        return "http://" + hier.getHostAddress() + ":" + d.getLocalPort() + pad;
    }

    static synchronized void sluit() {
        if (deur != null) try { deur.close(); } catch (IOException e) { /* was al dicht */ }
        deur = null;
        film = null;
        lus = null;
    }

    private static void open(ServerSocket d) {
        try {
            while (true) {
                final Socket k = d.accept();
                synchronized (Film.class) { if (klanten >= 12) { k.close(); continue; } klanten++; }
                Thread t = new Thread() { @Override public void run() {
                    try { k.setSoTimeout(20000); if (eigenNet(k.getInetAddress())) geef(k); } catch (Exception e) { /* de tv verbreekt vaak halverwege */ }
                    finally { try { k.close(); } catch (IOException e) { /* klaar */ } synchronized (Film.class) { klanten--; } }
                } };
                t.setDaemon(true);
                t.start();
            }
        } catch (IOException e) { synchronized (Film.class) { if (deur == d) sluit(); } }
    }

    private static boolean eigenNet(InetAddress a) { return a.isSiteLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress(); }

    private static void geef(Socket k) throws IOException {
        InputStream in = new BufferedInputStream(k.getInputStream());
        String eerste = regel(in), bereik = null;
        for (int i = 0; i < 60; i++) {
            String r = regel(in);
            if (r.isEmpty()) break;
            if (r.toLowerCase(java.util.Locale.ROOT).startsWith("range:")) bereik = r.substring(6).trim();
        }
        byte[] f, l;
        long groot;
        String p, s;
        synchronized (Film.class) { f = film; l = lus; groot = f == null ? 0 : f.length + (long) l.length * keer; p = pad; s = soort; }
        OutputStream uit = k.getOutputStream();
        String[] w = eerste.split(" ");
        boolean hoofd = w[0].equals("HEAD");
        if (f == null || w.length < 2 || !(hoofd || w[0].equals("GET")) || !w[1].split("\\?")[0].equals(p)) { kop(uit, "404 Not Found", "Content-Length: 0\r\n"); return; }
        long van = 0, tot = groot - 1;
        boolean deels = false;
        if (bereik != null && bereik.matches("bytes=(\\d{1,10}-\\d{0,10}|-\\d{1,10})")) {
            String[] g = bereik.substring(6).split("-", -1);
            long a, b;
            if (g[0].isEmpty()) { a = Math.max(0, groot - Long.parseLong(g[1])); b = groot - 1; }
            else { a = Long.parseLong(g[0]); b = g[1].isEmpty() ? groot - 1 : Math.min(groot - 1, Long.parseLong(g[1])); }
            if (a > b) { kop(uit, "416 Range Not Satisfiable", "Content-Range: bytes */" + groot + "\r\nContent-Length: 0\r\n"); return; }
            van = a; tot = b; deels = true;
        }
        kop(uit, deels ? "206 Partial Content" : "200 OK", "Content-Type: " + s + "\r\nContent-Length: " + (tot - van + 1) + "\r\n" + (deels ? "Content-Range: bytes " + van + "-" + tot + "/" + groot + "\r\n" : "")
            + "Accept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\ntransferMode.dlna.org: " + (s.startsWith("video") ? "Streaming" : "Interactive") + "\r\ncontentFeatures.dlna.org: DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000\r\n");
        if (hoofd) return;
        for (long i = van; i <= tot; ) {
            byte[] d = i < f.length ? f : l;
            int o = (int) (i < f.length ? i : (i - f.length) % l.length), n = (int) Math.min(Math.min(65536, d.length - o), tot - i + 1);
            uit.write(d, o, n);
            i += n;
        }
        uit.flush();
    }

    private static void kop(OutputStream uit, String stand, String rest) throws IOException { uit.write(("HTTP/1.1 " + stand + "\r\n" + rest + "Connection: close\r\n\r\n").getBytes("ISO-8859-1")); uit.flush(); }

    private static String regel(InputStream in) throws IOException {
        StringBuilder s = new StringBuilder();
        for (int c; (c = in.read()) >= 0 && c != '\n'; ) { if (c != '\r') s.append((char) c); if (s.length() > 4000) throw new IOException("Te lang"); }
        return s.toString();
    }

    /** Het adres van dit toestel op het netwerk waar ook Home Assistant zit. */
    static InetAddress adres(String huis) {
        try {
            DatagramSocket s = new DatagramSocket();
            try { s.connect(InetAddress.getByName(huis), 9); InetAddress a = s.getLocalAddress(); if (a instanceof Inet4Address && (a.isSiteLocalAddress() || a.isLoopbackAddress())) return a; } finally { s.close(); }
        } catch (Exception e) { /* dan zelf zoeken */ }
        InetAddress goed = null;
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) { if (n.getName().startsWith("wlan") || n.getName().startsWith("eth")) return a; if (goed == null) goed = a; }
            }
        } catch (Exception e) { /* geen netwerk */ }
        return goed;
    }
}
