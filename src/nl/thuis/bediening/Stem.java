package nl.thuis.bediening;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.Locale;
import org.json.JSONArray;

/** Laat Android zinnen inspreken en geeft het geluid terug, zodat het in het filmpje kan. */
final class Stem extends UtteranceProgressListener implements TextToSpeech.OnInitListener {
    interface Melder { void stuk(int nummer, String geluid); }
    private final JSONArray zinnen;
    private final Melder melder;
    private final File map;
    private final String merk = "dag" + System.nanoTime();
    private TextToSpeech tts;
    private boolean klaar = false;
    private int nog;

    Stem(Context c, JSONArray zinnen, Melder melder) {
        this.zinnen = zinnen;
        this.melder = melder;
        map = c.getCacheDir();
        nog = zinnen.length();
        tts = new TextToSpeech(c.getApplicationContext(), this);
    }

    @Override public void onInit(int stand) {
        try {
            if (stand != TextToSpeech.SUCCESS) { stop(); return; }
            int t = tts.setLanguage(new Locale("nl", "NL"));
            if (t < 0) t = tts.setLanguage(new Locale("nl"));
            if (t < 0 || nog == 0) { stop(); return; }
            tts.setOnUtteranceProgressListener(this);
            for (int i = 0; i < zinnen.length(); i++)
                if (tts.synthesizeToFile(zinnen.optString(i), new Bundle(), bestand(i), String.valueOf(i)) != TextToSpeech.SUCCESS) af(i, "");
        } catch (Exception e) { stop(); }
    }

    private File bestand(int i) { return new File(map, merk + "-" + i + ".wav"); }

    @Override public void onStart(String id) { }
    @Override public void onError(String id) { af(Integer.parseInt(id), ""); }
    @Override public void onDone(String id) {
        int i = Integer.parseInt(id);
        String g = "";
        try {
            FileInputStream in = new FileInputStream(bestand(i));
            try {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] b = new byte[16384];
                for (int n; (n = in.read(b)) > 0 && o.size() < 6000000; ) o.write(b, 0, n);
                g = Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
            } finally { in.close(); }
        } catch (Exception e) { /* dan zonder geluid bij deze zin */ }
        af(i, g);
    }

    private synchronized void af(int i, String g) {
        bestand(i).delete();
        if (klaar) return;
        melder.stuk(i, g);
        if (--nog <= 0) stop();
    }

    synchronized void stop() {
        if (klaar) return;
        klaar = true;
        melder.stuk(-1, "");
        try { tts.shutdown(); } catch (Exception e) { /* was al weg */ }
        for (int i = 0; i < zinnen.length(); i++) bestand(i).delete();
    }
}
