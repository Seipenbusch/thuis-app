package nl.thuis.bediening;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Thuis als startscherm: de andere apps tonen en openen. */
final class Apps {
    interface Geef { void js(String s); }
    private static final int MAAT = 136;
    private static boolean bezig = false;
    private Apps() { }

    private static Intent alle() { return new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER); }

    static boolean isStart(Context c) {
        ResolveInfo r = c.getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
        return r != null && r.activityInfo != null && c.getPackageName().equals(r.activityInfo.packageName);
    }

    /** Aan: meld de app aan als startscherm en laat kiezen. Uit: Android valt vanzelf terug op het oude startscherm. */
    static void stel(Activity a, boolean aan) {
        a.getPackageManager().setComponentEnabledSetting(new ComponentName(a, a.getPackageName() + ".Start"),
            aan ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        if (!aan || isStart(a)) return;
        try { a.startActivity(new Intent("android.settings.HOME_SETTINGS")); }
        catch (Exception e) { try { a.startActivity(new Intent("android.settings.MANAGE_DEFAULT_APPS_SETTINGS")); } catch (Exception f) { /* dan zelf via de instellingen */ } }
    }

    /** Opent alleen apps die zelf ook in een gewoon appmenu staan. */
    static boolean open(Activity a, String pakket, String scherm) {
        try {
            for (ResolveInfo r : a.getPackageManager().queryIntentActivities(alle().setPackage(pakket), 0)) {
                if (!r.activityInfo.name.equals(scherm)) continue;
                a.startActivity(alle().setComponent(new ComponentName(pakket, scherm)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
                return true;
            }
        } catch (Exception e) { /* net verwijderd of niet toegestaan */ }
        return false;
    }

    /** Eerst de namen, dan de pictogrammen in groepjes. */
    static void lijst(Context c, Geef g) {
        synchronized (Apps.class) { if (bezig) return; bezig = true; }
        try {
            PackageManager p = c.getPackageManager();
            List<ResolveInfo> l = p.queryIntentActivities(alle(), 0);
            JSONArray namen = new JSONArray();
            for (ResolveInfo r : l) if (!r.activityInfo.packageName.equals(c.getPackageName())) namen.put(new JSONObject().put("p", r.activityInfo.packageName).put("a", r.activityInfo.name).put("n", String.valueOf(r.loadLabel(p))));
            g.js("window.onApps&&onApps(" + namen + ")");
            JSONObject groep = new JSONObject();
            for (ResolveInfo r : l) {
                if (r.activityInfo.packageName.equals(c.getPackageName())) continue;
                try { groep.put(r.activityInfo.packageName + "/" + r.activityInfo.name, plaatje(r.loadIcon(p))); } catch (Exception e) { /* zonder pictogram */ }
                if (groep.length() == 12) { g.js("window.onAppPic&&onAppPic(" + groep + ")"); groep = new JSONObject(); }
            }
            if (groep.length() > 0) g.js("window.onAppPic&&onAppPic(" + groep + ")");
        } catch (Exception e) { g.js("window.onApps&&onApps([])"); }
        finally { synchronized (Apps.class) { bezig = false; } }
    }

    private static String plaatje(Drawable d) {
        Bitmap b = Bitmap.createBitmap(MAAT, MAAT, Bitmap.Config.ARGB_8888);
        d.setBounds(0, 0, MAAT, MAAT);
        d.draw(new Canvas(b));
        ByteArrayOutputStream uit = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, uit);
        b.recycle();
        return "data:image/png;base64," + Base64.encodeToString(uit.toByteArray(), Base64.NO_WRAP);
    }
}
