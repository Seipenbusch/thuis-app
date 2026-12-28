package nl.thuis.bediening;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Laat Android zinnen inspreken en geeft het geluid terug, zodat het in het filmpje kan. */
final class Stem extends UtteranceProgressListener implements TextToSpeech.OnInitListener {
    interface Melder { void stuk(int nummer, String geluid); void lijst(String stemmen); }
    private final JSONArray zinnen;
    private final String stem;
    private final Locale taal;
    private final float tempo, hoogte;
    private final Melder melder;
    private final File map;
    private final String merk = "dag" + System.nanoTime();
    private TextToSpeech tts;
    private boolean klaar = false;
    private int nog;

    Stem(Context c, JSONObject wens, Melder melder) {
        zinnen = wens.optJSONArray("zinnen") == null ? new JSONArray() : wens.optJSONArray("zinnen");
        stem = wens.optString("stem");
        taal = "en-GB".equals(wens.optString("taal")) ? Locale.UK : new Locale("nl", "NL");
        tempo = grens(wens.optDouble("tempo", 1));
        hoogte = grens(wens.optDouble("hoogte", 1));
        this.melder = melder;
        map = c.getCacheDir();
        nog = zinnen.length();
        tts = new TextToSpeech(c.getApplicationContext(), this);
    }

    private static float grens(double v) { return (float) Math.max(0.6, Math.min(1.5, v)); }

    /** De Nederlandse en Engelse stemmen die dit toestel kent. */
    private String lijst() {
        JSONArray l = new JSONArray();
        try {
            for (Voice v : tts.getVoices()) if (v.getLocale() != null && v.getLocale().getLanguage().matches("nl|en"))
                l.put(new JSONObject().put("n", v.getName()).put("taal", v.getLocale().getLanguage()).put("land", v.getLocale().getCountry()).put("q", v.getQuality()).put("net", v.isNetworkConnectionRequired()).put("weg", v.getFeatures() != null && v.getFeatures().contains("notInstalled")));
        } catch (Exception e) { /* dan alleen de gewone stem */ }
        return l.toString();
    }

    @Override public void onInit(int stand) {
        try {
            if (stand != TextToSpeech.SUCCESS) { stop(); return; }
            if (nog == 0) { melder.lijst(lijst()); stop(); return; }
            int t = tts.setLanguage(taal);
            if (t < 0) t = tts.setLanguage(new Locale(taal.getLanguage()));
            if (t < 0) { stop(); return; }
            if (!stem.isEmpty()) try { for (Voice v : tts.getVoices()) if (v.getName().equals(stem)) { tts.setVoice(v); break; } } catch (Exception e) { /* dan de gewone stem */ }
            tts.setSpeechRate(tempo);
            tts.setPitch(hoogte);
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
