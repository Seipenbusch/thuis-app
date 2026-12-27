package nl.thuis.bediening;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;

/** Widget met maximaal vier knoppen. Alle widgets tonen dezelfde knoppen. */
public final class Widget extends AppWidgetProvider {
    private static final String TIK = "nl.thuis.bediening.TIK";
    private static final int VAST = 0x04000000; // FLAG_IMMUTABLE
    private static final int[] KNOP = { R.id.k0, R.id.k1, R.id.k2, R.id.k3 };

    static void bewaar(Context c, String json) {
        c.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().putString("gegevens", json).apply();
        teken(c, -1);
    }

    private static JSONObject gegevens(Context c) {
        try { return new JSONObject(c.getSharedPreferences("widget", Context.MODE_PRIVATE).getString("gegevens", "{}")); }
        catch (Exception e) { return new JSONObject(); }
    }

    private static void teken(Context c, int bezig) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        JSONArray l = gegevens(c).optJSONArray("knoppen");
        int n = l == null ? 0 : l.length();
        for (int i = 0; i < KNOP.length; i++) {
            v.setViewVisibility(KNOP[i], i < n ? View.VISIBLE : View.GONE);
            if (i >= n) continue;
            v.setTextViewText(KNOP[i], i == bezig ? "Bezig" : l.optJSONObject(i).optString("t"));
            Intent t = new Intent(c, Widget.class).setAction(TIK).setData(Uri.parse("thuis:" + i)).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
            v.setOnClickPendingIntent(KNOP[i], PendingIntent.getBroadcast(c, i, t, PendingIntent.FLAG_UPDATE_CURRENT | VAST));
        }
        v.setViewVisibility(R.id.leeg, n == 0 ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.leeg, PendingIntent.getActivity(c, 9, new Intent(c, Scherm.class), PendingIntent.FLAG_UPDATE_CURRENT | VAST));
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, Widget.class), v);
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { teken(c, -1); }

    @Override public void onReceive(final Context c, Intent i) {
        if (!TIK.equals(i.getAction()) || i.getData() == null) { super.onReceive(c, i); return; }
        final int nummer;
        try { nummer = Integer.parseInt(i.getData().getSchemeSpecificPart()); } catch (NumberFormatException e) { return; }
        teken(c, nummer);
        final PendingResult klaar = goAsync();
        new Thread() {
            @Override public void run() {
                String fout = null;
                try { Huis.voerUit(gegevens(c), nummer); }
                catch (java.io.IOException e) { fout = e.getMessage(); }
                catch (Exception e) { fout = "Open Thuis en stel de widget opnieuw in"; }
                final String tekst = fout;
                new Handler(Looper.getMainLooper()).post(new Runnable() {
                    @Override public void run() {
                        teken(c, -1);
                        if (tekst != null) Toast.makeText(c, tekst, Toast.LENGTH_LONG).show();
                        klaar.finish();
                    }
                });
            }
        }.start();
    }
}
