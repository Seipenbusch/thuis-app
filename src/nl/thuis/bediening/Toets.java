package nl.thuis.bediening;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URLEncoder;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import org.json.JSONObject;

/** Kleine afstandsbediening voor een Samsung-tv: koppelen en één toets sturen. */
final class Toets {
    private static final int POORT = 8002;
    private static final SecureRandom TOEVAL = new SecureRandom();

    /** De tv heeft een eigen, onbekend certificaat. Alleen voor deze verbinding, naar een adres in het eigen netwerk, is dat goed. */
    private static Socket verbind(String ip, int poort) throws Exception {
        TrustManager[] elk = { new X509TrustManager() {
            @Override public void checkClientTrusted(X509Certificate[] c, String s) {}
            @Override public void checkServerTrusted(X509Certificate[] c, String s) {}
            @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        } };
        SSLContext t = SSLContext.getInstance("TLS");
        t.init(null, elk, TOEVAL);
        Socket kaal = new Socket();
        kaal.connect(new InetSocketAddress(ip, poort), 4000);
        SSLSocket s = (SSLSocket) t.getSocketFactory().createSocket(kaal, ip, poort, true);
        s.setSoTimeout(8000);
        s.startHandshake();
        return s;
    }

    private static String regel(DataInputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (int b; (b = in.read()) != '\n'; ) { if (b < 0 || o.size() > 4000) throw new IOException("De tv verbreekt de verbinding"); if (b != '\r') o.write(b); }
        return o.toString("UTF-8");
    }

    private static void stuur(OutputStream uit, int soort, byte[] d) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] m = new byte[4];
        TOEVAL.nextBytes(m);
        o.write(0x80 | soort);
        if (d.length < 126) o.write(0x80 | d.length); else { o.write(0x80 | 126); o.write(d.length >> 8); o.write(d.length); }
        o.write(m);
        for (int i = 0; i < d.length; i++) o.write(d[i] ^ m[i % 4]);
        uit.write(o.toByteArray());
        uit.flush();
    }

    /** Geeft het volgende tekstbericht. */
    private static String lees(DataInputStream in, OutputStream uit) throws IOException {
        while (true) {
            int a = in.readUnsignedByte(), b = in.readUnsignedByte();
            long n = b & 127;
            if (n == 126) n = in.readUnsignedShort(); else if (n == 127) n = in.readLong();
            if (n < 0 || n > 200000) throw new IOException("Onverwacht antwoord van de tv");
            byte[] m = new byte[4];
            if ((b & 128) != 0) in.readFully(m);
            byte[] d = new byte[(int) n];
            in.readFully(d);
            if ((b & 128) != 0) for (int i = 0; i < d.length; i++) d[i] ^= m[i % 4];
            switch (a & 15) {
                case 1: return new String(d, "UTF-8");
                case 8: throw new IOException("De tv verbreekt de verbinding");
                case 9: stuur(uit, 10, d); break;
                default: break;
            }
        }
    }

    /** Verbindt met de tv, wacht zo nodig op toestemming op het scherm en stuurt daarna de toets. Geeft de sleutel voor de volgende keer. */
    static String druk(String ip, String sleutel, String toets, int wacht) throws Exception {
        if (!sleutel.matches("[0-9A-Za-z_-]{0,64}") || !toets.matches("(KEY_[A-Z0-9_]{1,30})?")) throw new IOException("Onbekende toets");
        Socket s = verbind(ip, POORT);
        try {
            DataInputStream in = new DataInputStream(new java.io.BufferedInputStream(s.getInputStream()));
            OutputStream uit = s.getOutputStream();
            byte[] k = new byte[16];
            TOEVAL.nextBytes(k);
            uit.write(("GET /api/v2/channels/samsung.remote.control?name=" + URLEncoder.encode(Tekst.basis64("Thuis".getBytes("UTF-8")), "UTF-8") + (sleutel.isEmpty() ? "" : "&token=" + sleutel)
                + " HTTP/1.1\r\nHost: " + ip + ":" + POORT + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: " + Tekst.basis64(k) + "\r\nSec-WebSocket-Version: 13\r\n\r\n").getBytes("UTF-8"));
            uit.flush();
            if (!regel(in).contains(" 101")) throw new IOException("De tv weigert de verbinding");
            while (!regel(in).isEmpty()) { /* kopregels zijn niet nodig */ }
            s.setSoTimeout(wacht);
            for (int n = 0; n < 20; n++) {
                JSONObject j = new JSONObject(lees(in, uit));
                String e = j.optString("event");
                if (e.equals("ms.channel.unauthorized")) throw new IOException("Op de tv is geen toestemming gegeven");
                if (e.equals("ms.channel.timeOut")) throw new IOException("Er is op de tv niet op Toestaan gedrukt");
                if (!e.equals("ms.channel.connect")) continue;
                JSONObject d = j.optJSONObject("data");
                String nieuw = d == null ? "" : d.optString("token");
                if (!toets.isEmpty()) {
                    stuur(uit, 1, new JSONObject().put("method", "ms.remote.control").put("params", new JSONObject().put("Cmd", "Click").put("DataOfCmd", toets).put("Option", "false").put("TypeOfRemote", "SendRemoteKey")).toString().getBytes("UTF-8"));
                    Thread.sleep(700);
                }
                stuur(uit, 8, new byte[] { 3, (byte) 232 });
                return nieuw.isEmpty() ? sleutel : nieuw;
            }
            throw new IOException("De tv geeft geen toestemming");
        } finally { s.close(); }
    }

    private Toets() {}
}
