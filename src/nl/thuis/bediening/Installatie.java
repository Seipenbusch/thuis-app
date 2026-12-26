package nl.thuis.bediening;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;

/** Downloadt een update en geeft hem aan Android. Android weigert een APK met een andere sleutel. */
public final class Installatie extends BroadcastReceiver {
    static void start(Context c, String link) throws Exception {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) {
            try { PackageInstaller.SessionParams.class.getMethod("setRequireUserAction", int.class).invoke(p, 2); }
            catch (Exception e) { /* dan vraagt Android gewoon om toestemming */ }
        }
        int id = pi.createSession(p);
        PackageInstaller.Session s = pi.openSession(id);
        HttpURLConnection h = null;
        try {
            h = Bron.open(link);
            long lengte = h.getContentLength(), totaal = 0;
            InputStream in = h.getInputStream();
            OutputStream uit = s.openWrite("thuis.apk", 0, lengte > 0 ? lengte : -1);
            try {
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) > 0; ) { uit.write(b, 0, n); totaal += n; }
                s.fsync(uit);
            } finally { uit.close(); }
            if (totaal == 0 || (lengte > 0 && totaal != lengte)) throw new IOException("Download is niet compleet");
            int vlag = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0); // FLAG_MUTABLE
            PendingIntent t = PendingIntent.getBroadcast(c, id, new Intent(c, Installatie.class), vlag);
            s.commit(t.getIntentSender());
        } catch (Exception e) {
            s.abandon();
            throw e;
        } finally {
            if (h != null) h.disconnect();
            s.close();
        }
    }

    @Override public void onReceive(Context c, Intent i) {
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent vraag = (Intent) i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (vraag != null) c.startActivity(vraag.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Scherm.klaar(null);
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            Scherm.klaar("Bijwerken is geannuleerd");
        } else if (status == PackageInstaller.STATUS_FAILURE_CONFLICT || status == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE) {
            Scherm.klaar("Deze update past niet bij de app op dit toestel");
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            Scherm.klaar("Bijwerken is mislukt");
        }
    }
}
