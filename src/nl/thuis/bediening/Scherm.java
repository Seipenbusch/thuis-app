package nl.thuis.bediening;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ServerSocket;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import org.json.JSONException;
import org.json.JSONObject;

/** Het enige scherm: toont de app uit assets en, alleen tijdens inloggen, de pagina van Home Assistant. */
public final class Scherm extends Activity {
    private static final String APP = "file:///android_asset/index.html";
    private static final int SPRAAK = 7, FOTO = 8, CAMERA = 9, MELDING = 10;
    private Oog oog;
    private int kijk = 0;                     // 0 niet kijken, 1 alleen dichtbij, 2 hele kamer
    private String gewacht;                   // antwoord van Spotify dat binnenkwam terwijl de browser voor stond
    private ServerSocket luister;
    private int boven = 0, onder = 0;         // kleur van de balken, 0 is wit of zwart
    private static WeakReference<Scherm> nu = new WeakReference<Scherm>(null);
    private WebView web;
    private volatile boolean eigen = false;   // staat onze eigen pagina open?
    private volatile String terug = null;     // adres waar Home Assistant na inloggen heen gaat
    private volatile String aangeboden = null;
    private boolean donker = false, wakker = false, voor = false;
    private boolean zuinig = false, uit = false, opslot = false; // op accu, scherm mag uit, boven het vergrendelscherm
    private WifiManager.WifiLock slot;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        nu = new WeakReference<Scherm>(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false); // anders blijft een timer stil
        s.setTextZoom(100);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Brug(), "ThuisApp");
        web.setWebViewClient(new Pagina());
        web.setWebChromeClient(new Vragen());
        setContentView(web);
        balken();
        open("");
    }

    private void open(String staart) { terug = null; eigen = true; web.loadUrl(APP + staart); }

    @Override protected void onResume() { super.onResume(); web.onResume(); balken(); voor = true; wifi(wakker && !zuinig); kijken(); if (gewacht != null && eigen) { web.evaluateJavascript(gewacht, null); gewacht = null; } }
    @Override protected void onPause() { web.onPause(); voor = false; kijken(); wifi(false); super.onPause(); }
    @Override protected void onDestroy() { if (oog != null) { oog.sluit(); oog = null; } web.destroy(); super.onDestroy(); }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) balken(); }

    @Override public void onBackPressed() {
        if (!eigen) { open(""); return; }
        web.evaluateJavascript("window.onBack?onBack():false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v) && !Apps.isStart(Scherm.this)) moveTaskToBack(true); }
        });
    }

    private void balken() {
        int kleur = Color.parseColor(donker ? "#111111" : "#FFFFFF");
        getWindow().getDecorView().setBackgroundColor(boven == 0 ? kleur : boven);
        getWindow().setStatusBarColor(boven == 0 ? kleur : boven);
        getWindow().setNavigationBarColor(onder == 0 ? kleur : onder);
        int v = donker ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | 0x10; // lichte navigatiebalk
        if (wakker) v |= View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION;
        getWindow().getDecorView().setSystemUiVisibility(v);
        if (wakker && !uit) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /** Houdt wifi wakker zolang de app op een vaste tablet in beeld is. */
    private void wifi(boolean aan) {
        if (slot == null) {
            WifiManager m = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (m == null) return;
            slot = m.createWifiLock(Build.VERSION.SDK_INT >= 29 ? 4 : WifiManager.WIFI_MODE_FULL_HIGH_PERF, "thuis"); // 4: lage vertraging
            slot.setReferenceCounted(false);
        }
        if (aan && !slot.isHeld()) slot.acquire();
        else if (!aan && slot.isHeld()) slot.release();
    }

    private boolean magCamera() { return checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED; }

    /** Zet de camera aan of uit. Hij kijkt alleen zolang het rustscherm in beeld is. */
    private void kijken() {
        if (oog != null) { oog.sluit(); oog = null; }
        if (kijk == 0 || !voor || !eigen) return;
        if (!magCamera()) { camera("nee"); return; }
        oog = new Oog(kijk == 1, new Oog.Melder() {
            @Override public void gezien() { js("window.onNear&&onNear()"); }
            @Override public void mislukt() { camera("fout"); }
        });
    }

    private void js(final String s) { runOnUiThread(new Runnable() { @Override public void run() { if (eigen && !isDestroyed()) web.evaluateJavascript(s, null); } }); }
    private void melding(String stand) { js("window.onMeld&&onMeld('" + stand + "')"); }
    private boolean magMelden() {
        try { Object m = getSystemService(NOTIFICATION_SERVICE); return (Boolean) m.getClass().getMethod("areNotificationsEnabled").invoke(m); } catch (Exception e) { return true; }
    }
    private void camera(String stand) { js("window.onCam&&onCam('" + stand + "')"); }

    @Override protected void onNewIntent(android.content.Intent i) {
        super.onNewIntent(i);
        if (i.hasCategory(Intent.CATEGORY_HOME)) { if (eigen) js("window.onStart&&onStart()"); return; }
        if ("energie".equals(i.getStringExtra("tab"))) js("typeof ACT!=='undefined'&&ACT.tab('energie')");
    }

    @Override public void onRequestPermissionsResult(int vraag, String[] r, int[] u) {
        if (vraag == CAMERA) camera(magCamera() ? "ok" : "nee");
        if (vraag == MELDING) melding(magMelden() ? "ok" : "nee");
    }

    @Override protected void onActivityResult(int vraag, int uitkomst, Intent i) {
        super.onActivityResult(vraag, uitkomst, i);
        if (vraag == FOTO) { if (uitkomst == RESULT_OK && i != null && i.getData() != null) foto(i.getData()); else fotoKlaar("", null); return; }
        if (vraag != SPRAAK || uitkomst != RESULT_OK || i == null) return;
        ArrayList<String> l = i.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (l != null && !l.isEmpty()) spraak(l.get(0), null);
    }

    private void spraak(String tekst, String fout) {
        if (eigen && !isDestroyed()) web.evaluateJavascript("window.onSpeech&&onSpeech(" + (tekst == null ? "null" : JSONObject.quote(tekst)) + "," + (fout == null ? "null" : JSONObject.quote(fout)) + ")", null);
    }

    /** Verkleint een gekozen foto tot hoogstens 1600 pixels en zet hem rechtop. */
    private void foto(final Uri u) {
        new Thread() {
            @Override public void run() {
                String d = "", fout = null;
                try {
                    BitmapFactory.Options o = new BitmapFactory.Options();
                    o.inJustDecodeBounds = true;
                    InputStream in = getContentResolver().openInputStream(u);
                    try { BitmapFactory.decodeStream(in, null, o); } finally { in.close(); }
                    int groot = Math.max(o.outWidth, o.outHeight);
                    if (groot <= 0) throw new IOException("Geen afbeelding");
                    o.inJustDecodeBounds = false;
                    o.inSampleSize = 1;
                    while (groot / (o.inSampleSize * 2) >= 1600) o.inSampleSize *= 2;
                    in = getContentResolver().openInputStream(u);
                    Bitmap b;
                    try { b = BitmapFactory.decodeStream(in, null, o); } finally { in.close(); }
                    int stand = 1;
                    in = getContentResolver().openInputStream(u);
                    try { stand = ExifInterface.class.getConstructor(InputStream.class).newInstance(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1); }
                    catch (Exception e) { /* geen draaiing bekend */ } finally { in.close(); }
                    float schaal = Math.min(1f, 1600f / Math.max(b.getWidth(), b.getHeight()));
                    Matrix m = new Matrix();
                    m.postScale(schaal, schaal);
                    m.postRotate(stand == 6 ? 90 : stand == 3 ? 180 : stand == 8 ? 270 : 0);
                    b = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
                    ByteArrayOutputStream uit = new ByteArrayOutputStream();
                    b.compress(Bitmap.CompressFormat.JPEG, 78, uit);
                    d = "data:image/jpeg;base64," + Base64.encodeToString(uit.toByteArray(), Base64.NO_WRAP);
                } catch (Exception e) { fout = "Deze foto kan niet worden geopend"; }
                catch (OutOfMemoryError e) { fout = "Deze foto is te groot"; }
                fotoKlaar(d, fout);
            }
        }.start();
    }

    private void fotoKlaar(final String d, final String fout) {
        runOnUiThread(new Runnable() { @Override public void run() {
            if (eigen && !isDestroyed()) web.evaluateJavascript("window.onPhoto&&onPhoto(" + JSONObject.quote(d) + "," + (fout == null ? "null" : JSONObject.quote(fout)) + ")", null);
        } });
    }

    private void meld(final JSONObject j) {
        runOnUiThread(new Runnable() {
            @Override public void run() { if (eigen && !isDestroyed()) web.evaluateJavascript("window.onUpdate&&onUpdate(" + j + ")", null); }
        });
    }

    /** Laat de app weten dat downloaden of installeren klaar is. */
    static void klaar(String fout) {
        Scherm s = nu.get();
        if (s == null) return;
        try {
            JSONObject j = new JSONObject().put("busy", false);
            if (fout != null) j.put("error", fout);
            s.meld(j);
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    /** Functies die de eigen pagina mag aanroepen. De inlogpagina van Home Assistant mag dat niet. */
    private final class Brug {
        @JavascriptInterface public String version() {
            try {
                PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
                return new JSONObject().put("code", p.versionCode).put("name", p.versionName).toString();
            } catch (Exception e) { return "{\"code\":0,\"name\":\"?\"}"; }
        }

        @JavascriptInterface public void login(final String adres, final String naar) {
            if (!eigen || !adres.matches("(?i)https?://.*")) return;
            runOnUiThread(new Runnable() {
                @Override public void run() { eigen = false; kijk = 0; uit = false; kijken(); terug = naar; web.loadUrl(adres); }
            });
        }

        @JavascriptInterface public void bars(final boolean d) {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() { donker = d; balken(); } });
        }

        /** Haalt gegevens op bij Buienradar of Spotify. */
        @JavascriptInterface public void web(final String id, final String u, final String inhoud, final String sleutel) {
            if (!eigen) return;
            new Thread() {
                @Override public void run() {
                    String[] r;
                    try { r = Web.haal(u, inhoud, sleutel); } catch (Exception e) { r = new String[] { "0", "" }; }
                    final String js = "window.onWeb&&onWeb(" + JSONObject.quote(id) + "," + r[0] + "," + JSONObject.quote(r[1]) + ")";
                    runOnUiThread(new Runnable() { @Override public void run() { if (eigen && !isDestroyed()) web.evaluateJavascript(js, null); } });
                }
            }.start();
        }

        /** Opent de aanmelding van Spotify in de browser en vangt het antwoord op. */
        @JavascriptInterface public void spotify(final String u) {
            if (!eigen || !u.startsWith("https://accounts.spotify.com/authorize?")) return;
            new Thread() {
                @Override public void run() {
                    String q = "", fout = null;
                    try {
                        ServerSocket oud = luister;
                        if (oud != null) oud.close();
                        final ServerSocket s = Web.luister();
                        luister = s;
                        runOnUiThread(new Runnable() { @Override public void run() {
                            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u))); }
                            catch (Exception e) { Toast.makeText(Scherm.this, "Er is geen browser op dit toestel", Toast.LENGTH_LONG).show(); try { s.close(); } catch (IOException x) { /* al dicht */ } }
                        } });
                        q = Web.wachtOpInloggen(s);
                    } catch (java.net.SocketTimeoutException e) { fout = "Het aanmelden duurde te lang. Probeer het opnieuw."; }
                    catch (java.net.BindException e) { fout = "Aanmelden lukt nu niet. Sluit de app en probeer het opnieuw."; }
                    catch (IOException e) { return; } // een nieuwe poging of geen browser
                    final String js = "window.onSpotify&&onSpotify(" + JSONObject.quote(q) + "," + (fout == null ? "null" : JSONObject.quote(fout)) + ")";
                    runOnUiThread(new Runnable() { @Override public void run() { if (isDestroyed()) return; if (voor && eigen) web.evaluateJavascript(js, null); else gewacht = js; } });
                }
            }.start();
        }

        /** Vraagt de tv in het eigen netwerk naar zijn apps, of opent er een. */
        @JavascriptInterface public void tv(final String id, final String wat, final String ip, final String ids) {
            if (!eigen) return;
            new Thread() {
                @Override public void run() {
                    final String js = "window.onTv&&onTv(" + JSONObject.quote(id) + "," + Tele.doe(wat, ip, ids) + ")";
                    runOnUiThread(new Runnable() { @Override public void run() { if (eigen && !isDestroyed()) web.evaluateJavascript(js, null); } });
                }
            }.start();
        }

        /** Het dagfilmpje: begin, deel en lus (base64), klaar (soort|adres van Home Assistant|herhalingen|minuten) of stop. Geeft bij klaar het adres voor de tv. */
        @JavascriptInterface public String film(String wat, String inhoud) {
            if (!eigen) return "";
            try {
                if ("begin".equals(wat)) Film.begin();
                else if ("deel".equals(wat) || "lus".equals(wat)) Film.deel(Base64.decode(inhoud, Base64.DEFAULT), "lus".equals(wat));
                else if ("klaar".equals(wat)) { String[] d = inhoud.split("\\|", 4); return Film.klaar(d[0], d[1], Integer.parseInt(d[2]), Integer.parseInt(d[3])); }
                else if ("stop".equals(wat)) Film.sluit();
                return "ok";
            } catch (Exception e) { return "FOUT " + e.getMessage(); }
            catch (OutOfMemoryError e) { Film.sluit(); return "FOUT Te weinig geheugen"; }
        }

        /** Haalt één ingesproken zin op bij Home Assistant. Andere adressen mogen niet. */
        @JavascriptInterface public void zin(final String id, final String adres) {
            if (!eigen) return;
            new Thread() { @Override public void run() {
                String g = "";
                try { if (adres.matches("https?://[A-Za-z0-9.:\\[\\]-]+/api/tts_proxy/[A-Za-z0-9_.-]+")) g = Base64.encodeToString(Bron.bytes(adres, 6000000), Base64.NO_WRAP); } catch (Exception e) { /* dan zonder geluid */ }
                js("window.onZin&&onZin(" + JSONObject.quote(id) + ",'" + g + "')");
            } }.start();
        }

        /** Spreekt zinnen in met een Nederlandse stem van Android. Zonder zinnen komt er een lijst met stemmen terug. */
        @JavascriptInterface public void zeg(final String id, final String wens) {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                try {
                    new Stem(Scherm.this, new JSONObject(wens), new Stem.Melder() {
                        @Override public void lijst(String l) { js("window.onStemmen&&onStemmen(" + l + ")"); }
                        @Override public void stuk(int i, String g) { js("window.onZeg&&onZeg(" + JSONObject.quote(id) + "," + i + ",'" + g + "')"); }
                    });
                } catch (Exception e) { js("window.onZeg&&onZeg(" + JSONObject.quote(id) + ",-1,'')"); }
            } });
        }

        @JavascriptInterface public void cam(final int k) {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() { if (kijk != k) { kijk = k; kijken(); } } });
        }

        /** Instellingen voor de melding bij goedkope stroom. */
        @JavascriptInterface public void stroom(String keuze) {
            if (!eigen || keuze == null || keuze.length() > 200) return;
            Stroom.stel(getApplicationContext(), keuze);
        }

        @JavascriptInterface public void meldask() {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                if (magMelden()) melding("ok"); else if (android.os.Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, MELDING); else melding("nee");
            } });
        }

        @JavascriptInterface public void camask() {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                if (magCamera()) camera("ok"); else requestPermissions(new String[] { android.Manifest.permission.CAMERA }, CAMERA);
            } });
        }

        @JavascriptInterface public void tint(final String b, final String o) {
            if (!eigen || !b.matches("#[0-9a-fA-F]{6}") || !o.matches("#[0-9a-fA-F]{6}")) return;
            runOnUiThread(new Runnable() { @Override public void run() { boven = Color.parseColor(b); onder = Color.parseColor(o); balken(); } });
        }

        @JavascriptInterface public void photo() {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE), FOTO); }
                catch (Exception e) { fotoKlaar("", "Er is geen app om een foto te kiezen"); }
            } });
        }

        @JavascriptInterface public void awake(final boolean a) {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() { wakker = a; balken(); wifi(a && voor && !zuinig); } });
        }

        @JavascriptInterface public String startstand() { return eigen && Apps.isStart(Scherm.this) ? "ja" : "nee"; }
        @JavascriptInterface public void startscherm(final boolean aan) {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() { Apps.stel(Scherm.this, aan); } });
        }
        @JavascriptInterface public boolean appstart(String pakket, String scherm) { return eigen && Apps.open(Scherm.this, pakket, scherm); }
        @JavascriptInterface public void apps() {
            if (!eigen) return;
            new Thread() { @Override public void run() { Apps.lijst(Scherm.this, new Apps.Geef() { @Override public void js(String s) { Scherm.this.js(s); } }); } }.start();
        }

        /** Hoe vol is de accu, en hangt het toestel aan de lader? */
        @JavascriptInterface public String accu() {
            if (!eigen) return "{}";
            try {
                Intent i = registerReceiver(null, new android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                if (i == null) return "{}";
                int n = i.getIntExtra("level", -1), vol = i.getIntExtra("scale", 100);
                return "{\"p\":" + (n < 0 || vol <= 0 ? -1 : Math.round(100f * n / vol)) + ",\"laadt\":" + (i.getIntExtra("plugged", 0) != 0) + "}";
            } catch (Exception e) { return "{}"; }
        }

        /** z: wifi mag slapen tussen berichten. u: het toestel mag het scherm zelf uitzetten. s: tonen boven het vergrendelscherm. */
        @JavascriptInterface public void zuinig(final boolean z, final boolean u, final boolean s) {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                zuinig = z; uit = u; opslot = s;
                if (opslot) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
                balken(); wifi(wakker && voor && !zuinig);
            } });
        }

        @JavascriptInterface public void api(final String id, final String methode, final String basis, final String pad, final String inhoud, final String sleutel) {
            if (!eigen) return;
            new Thread() {
                @Override public void run() {
                    String[] r;
                    try { r = Bron.automatisering(methode, basis, pad, inhoud, sleutel); }
                    catch (Exception e) { r = new String[] { "0", "{\"message\":\"Home Assistant is niet bereikbaar\"}" }; }
                    final String js = "window.onApi&&onApi(" + JSONObject.quote(id) + "," + r[0] + "," + JSONObject.quote(r[1]) + ")";
                    runOnUiThread(new Runnable() { @Override public void run() { if (eigen && !isDestroyed()) web.evaluateJavascript(js, null); } });
                }
            }.start();
        }

        /** Helderheid van het scherm, 0 tot 1. Onder 0 volgt de app weer de instelling van het toestel. */
        @JavascriptInterface public void bright(final float v) {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                WindowManager.LayoutParams p = getWindow().getAttributes();
                float n = v < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.min(1f, v);
                if (p.screenBrightness != n) { p.screenBrightness = n; getWindow().setAttributes(p); }
            } });
        }

        /** Opent de spraakherkenning van het toestel zelf. De app krijgt alleen de tekst, geen geluid. */
        @JavascriptInterface public void listen() {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "nl-NL");
                i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Wat zal ik doen?");
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                try { startActivityForResult(i, SPRAAK); }
                catch (Exception e) { spraak(null, "Spraakherkenning is niet beschikbaar op dit toestel"); }
            } });
        }

        /** Knoppen en inloggegevens voor de widget. Leeg bij uitloggen. */
        @JavascriptInterface public void widget(String json) {
            if (eigen) Widget.bewaar(getApplicationContext(), json.isEmpty() ? "{}" : json);
        }

        @JavascriptInterface public void pin() {
            if (!eigen) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                boolean gevraagd = false;
                try { // bestaat vanaf Android 8, maar niet in de SDK waarmee de app is gebouwd
                    gevraagd = (Boolean) AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, Bundle.class, PendingIntent.class)
                        .invoke(AppWidgetManager.getInstance(Scherm.this), new ComponentName(Scherm.this, Widget.class), null, null);
                } catch (Exception e) { /* dan met de hand */ }
                if (!gevraagd) Toast.makeText(Scherm.this, "Houd een lege plek op je beginscherm ingedrukt en kies Widgets, Thuis", Toast.LENGTH_LONG).show();
            } });
        }

        /** Haalt een afbeelding op, zodat de app er de kleuren uit kan lezen. */
        @JavascriptInterface public void pic(final String id, final String u) {
            if (!eigen || !u.matches("(?i)https?://.*")) return;
            new Thread() {
                @Override public void run() {
                    String d = "";
                    try { d = "data:image/*;base64," + Base64.encodeToString(Bron.bytes(u, 4000000), Base64.NO_WRAP); } catch (Exception e) { /* zonder kleuren verder */ }
                    final String js = "window.onPic&&onPic(" + JSONObject.quote(id) + "," + JSONObject.quote(d) + ")";
                    runOnUiThread(new Runnable() { @Override public void run() { if (eigen && !isDestroyed()) web.evaluateJavascript(js, null); } });
                }
            }.start();
        }

        @JavascriptInterface public void check(final String basis, final String repo) {
            if (!eigen) return;
            new Thread() {
                @Override public void run() {
                    JSONObject j = new JSONObject();
                    try {
                        try {
                            Bron.Update u = Bron.zoek(basis, repo);
                            if (u == null) j.put("code", 0);
                            else { aangeboden = u.apk; j.put("code", u.code).put("name", u.naam).put("apk", u.apk).put("notes", u.tekst); }
                        } catch (JSONException e) { throw e; }
                        catch (Exception e) { j.put("code", 0).put("error", String.valueOf(e.getMessage())); }
                    } catch (JSONException e) { return; }
                    meld(j);
                }
            }.start();
        }

        @JavascriptInterface public void install(final String apk) {
            if (!eigen || apk == null || !apk.equals(aangeboden)) return;
            new Thread() {
                @Override public void run() {
                    try { Installatie.start(getApplicationContext(), apk); }
                    catch (Exception e) { klaar("Downloaden is mislukt. Probeer het opnieuw."); }
                }
            }.start();
        }
    }

    private final class Pagina extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView w, String u) {
            if (terug != null && u.startsWith(terug + "&")) { open("#" + u.substring(u.indexOf('?') + 1)); return true; }
            if (eigen) return !u.startsWith("file:///android_asset/");
            Uri a = Uri.parse(u), b = Uri.parse(String.valueOf(terug));
            if (a.getHost() != null && a.getHost().equals(b.getHost())) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, a)); } catch (Exception e) { /* geen browser */ }
            return true;
        }

        @Override public void onReceivedError(WebView w, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame() && !eigen) open("#fout=1");
        }

        @Override public void onReceivedSslError(WebView w, SslErrorHandler h, SslError e) {
            h.cancel();
            if (!eigen) open("#fout=1");
        }
    }

    private final class Vragen extends WebChromeClient {
        @Override public boolean onJsConfirm(WebView w, String u, String tekst, final JsResult r) {
            new AlertDialog.Builder(Scherm.this).setMessage(tekst)
                .setPositiveButton("Ja", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int k) { r.confirm(); } })
                .setNegativeButton("Annuleer", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int k) { r.cancel(); } })
                .setOnCancelListener(new DialogInterface.OnCancelListener() { @Override public void onCancel(DialogInterface d) { r.cancel(); } })
                .show();
            return true;
        }

        @Override public boolean onJsPrompt(WebView w, String u, String tekst, String begin, final JsPromptResult r) {
            final EditText veld = new EditText(Scherm.this);
            veld.setSingleLine(true);
            veld.setText(begin);
            FrameLayout vak = new FrameLayout(Scherm.this);
            int m = Math.round(20 * getResources().getDisplayMetrics().density);
            vak.setPadding(m, m / 2, m, 0);
            vak.addView(veld);
            new AlertDialog.Builder(Scherm.this).setMessage(tekst).setView(vak)
                .setPositiveButton("Bewaar", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int k) { r.confirm(veld.getText().toString()); } })
                .setNegativeButton("Annuleer", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int k) { r.cancel(); } })
                .setOnCancelListener(new DialogInterface.OnCancelListener() { @Override public void onCancel(DialogInterface d) { r.cancel(); } })
                .show();
            return true;
        }
    }
}
