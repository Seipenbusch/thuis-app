package nl.thuis.bediening;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONObject;

/** Meldt wanneer stroom het goedkoopst is, ook als de app dicht is. */
public final class Stroom extends BroadcastReceiver {
    private static final String HAAL = "nl.thuis.PRIJS", MELD = "nl.thuis.GOEDKOOP", KANAAL = "stroom";
    private static final int VAST = 1 << 26; // PendingIntent.FLAG_IMMUTABLE

    private static SharedPreferences opslag(Context c) { return c.getSharedPreferences("stroom", Context.MODE_PRIVATE); }

    /** Nieuwe instellingen uit de app. */
    static void stel(Context c, String keuze) {
        if (keuze.equals(opslag(c).getString("keuze", ""))) { if (keuze.contains("\"on\":true")) plan(c, HAAL, 1, System.currentTimeMillis() + 5000, null); return; }
        opslag(c).edit().putString("keuze", keuze).apply();
        AlarmManager a = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        for (int i = 2; i < 6; i++) a.cancel(wens(c, MELD, i, null));
        if (keuze.contains("\"on\":true")) plan(c, HAAL, 1, System.currentTimeMillis() + 3000, null); else a.cancel(wens(c, HAAL, 1, null));
    }

    private static PendingIntent wens(Context c, String wat, int nr, String[] tekst) {
        Intent i = new Intent(c, Stroom.class).setAction(wat);
        if (tekst != null) i.putExtra("kop", tekst[0]).putExtra("tekst", tekst[1]).putExtra("tot", Long.parseLong(tekst[2])).putExtra("nr", nr);
        return PendingIntent.getBroadcast(c, nr, i, PendingIntent.FLAG_UPDATE_CURRENT | VAST);
    }

    private static void plan(Context c, String wat, int nr, long wanneer, String[] tekst) {
        ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, wanneer, wens(c, wat, nr, tekst));
    }

    static long om(int dag, int uur, int minuut) {
        Calendar k = Calendar.getInstance();
        k.set(Calendar.HOUR_OF_DAY, uur); k.set(Calendar.MINUTE, minuut); k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        k.add(Calendar.DAY_OF_YEAR, dag);
        return k.getTimeInMillis();
    }

    private static String cent(double p) { return Math.round(p * 100) + " cent per kWh"; }

    /** Haalt de prijzen op en zet de meldingen klaar. */
    private static void haal(Context c) {
        long nu = System.currentTimeMillis(), volgende = om(nu < om(0, 14, 10) ? 0 : 1, 14, 10);
        try {
            JSONObject w = new JSONObject(opslag(c).getString("keuze", "{}"));
            if (!w.optBoolean("on")) return;
            int uren = Math.max(1, Math.min(8, w.optInt("dur", 2))), van = w.optInt("from", 7), tot = w.optInt("to", 23);
            SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.ROOT);
            for (int d = 0; d < 2; d++) {
                if (d == 1 && nu < om(0, 13, 0)) break;
                String[] r = Web.haal(Prijs.adres(om(d, 12, 0)), null, null);
                Prijs p = r[0].equals("200") ? Prijs.lees(r[1]) : null;
                int i = p == null ? -1 : p.blok(uren, van, tot);
                if (i < 0) { if (p == null || p.begin.length == 0) volgende = nu + 3600000L; continue; }
                long eind = p.begin[i + uren - 1] + 3600000L;
                int even = Calendar.getInstance().get(Calendar.DAY_OF_YEAR) + d;
                if (p.begin[i] > nu + 60000) plan(c, MELD, 2 + even % 2, p.begin[i], new String[] { "Stroom is nu het goedkoopst", "Tot " + f.format(eind) + " ongeveer " + cent(p.gemiddeld(i, uren)) + ". Goed moment voor de was.", String.valueOf(eind) });
                if (d == 1 && w.optBoolean("eve") && nu < om(0, 20, 0)) plan(c, MELD, 4 + even % 2, om(0, 20, 0), new String[] { "Morgen goedkope stroom van " + f.format(p.begin[i]) + " tot " + f.format(eind), "Ongeveer " + cent(p.gemiddeld(i, uren)) + ". Je kunt de was alvast klaarzetten.", String.valueOf(om(1, 0, 0)) });
            }
        } catch (Exception e) { volgende = nu + 3600000L; }
        plan(c, HAAL, 1, volgende, null);
    }

    private static void meld(Context c, Intent i) {
        if (System.currentTimeMillis() > i.getLongExtra("tot", 0)) return;
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        try {
            // Kanalen bestaan sinds Android 8, de bouwbibliotheek is ouder.
            Class<?> k = Class.forName("android.app.NotificationChannel");
            Object kanaal = k.getConstructor(String.class, CharSequence.class, int.class).newInstance(KANAAL, "Goedkope stroom", 3);
            NotificationManager.class.getMethod("createNotificationChannel", k).invoke(m, kanaal);
            Notification.Builder b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, KANAAL);
            Intent open = new Intent(c, Scherm.class).putExtra("tab", "energie").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            String t = i.getStringExtra("tekst");
            b.setSmallIcon(R.drawable.melding).setContentTitle(i.getStringExtra("kop")).setContentText(t).setStyle(new Notification.BigTextStyle().bigText(t)).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 9, open, PendingIntent.FLAG_UPDATE_CURRENT | VAST));
            m.notify(40 + i.getIntExtra("nr", 0), b.build());
        } catch (Exception e) { /* zonder melding verder */ }
    }

    @Override public void onReceive(final Context c, final Intent i) {
        String a = i.getAction();
        if (MELD.equals(a)) { meld(c, i); return; }
        final PendingResult r = goAsync();
        new Thread() { @Override public void run() { try { haal(c.getApplicationContext()); } finally { r.finish(); } } }.start();
    }
}
