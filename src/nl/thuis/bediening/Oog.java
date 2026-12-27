package nl.thuis.bediening;

import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.os.Handler;
import android.os.HandlerThread;
import java.util.List;

/** Kijkt tijdens het rustscherm met de voorcamera of er iets beweegt: klein beeld, zo min mogelijk beelden per seconde. */
@SuppressWarnings("deprecation")
final class Oog {
    interface Melder { void gezien(); void mislukt(); }
    private static final int TUSSEN = 500;
    private final HandlerThread draad = new HandlerThread("oog");
    private final Handler h;
    private final Melder melder;
    private final Beweging beweging;
    private Camera c;
    private SurfaceTexture vlak;
    private volatile boolean dicht = false;
    private long gemeld = 0;

    Oog(boolean dichtbij, Melder m) {
        melder = m;
        beweging = new Beweging(dichtbij);
        draad.start();
        h = new Handler(draad.getLooper());
        h.post(new Runnable() { @Override public void run() { open(); } });
    }

    private void open() {
        if (dicht) return;
        try {
            int welke = -1;
            Camera.CameraInfo info = new Camera.CameraInfo();
            for (int i = 0; i < Camera.getNumberOfCameras(); i++) { Camera.getCameraInfo(i, info); if (info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT) { welke = i; break; } }
            if (welke < 0) throw new RuntimeException("Geen voorcamera");
            c = Camera.open(welke);
            Camera.Parameters p = c.getParameters();
            Camera.Size klein = null;
            for (Camera.Size s : p.getSupportedPreviewSizes()) if (s.width >= 160 && s.height >= 120 && (klein == null || s.width * s.height < klein.width * klein.height)) klein = s;
            if (klein != null) p.setPreviewSize(klein.width, klein.height);
            int[] traag = null;
            List<int[]> l = p.getSupportedPreviewFpsRange();
            if (l != null) for (int[] r : l) if (r[1] >= 5000 && (traag == null || r[1] < traag[1] || r[1] == traag[1] && r[0] < traag[0])) traag = r;
            if (traag != null) p.setPreviewFpsRange(traag[0], traag[1]);
            c.setParameters(p);
            final int w = c.getParameters().getPreviewSize().width, hg = c.getParameters().getPreviewSize().height;
            vlak = new SurfaceTexture(10);
            c.setPreviewTexture(vlak);
            c.setErrorCallback(new Camera.ErrorCallback() { @Override public void onError(int e, Camera k) { fout(); } });
            c.addCallbackBuffer(new byte[w * hg * 3 / 2]);
            c.setPreviewCallbackWithBuffer(new Camera.PreviewCallback() {
                @Override public void onPreviewFrame(final byte[] b, Camera k) {
                    if (dicht || b == null) return;
                    long nu = System.currentTimeMillis();
                    if (beweging.zie(b, w, hg) && nu - gemeld > 2000) { gemeld = nu; melder.gezien(); }
                    h.postDelayed(new Runnable() { @Override public void run() { if (!dicht && c != null) c.addCallbackBuffer(b); } }, TUSSEN);
                }
            });
            c.startPreview();
        } catch (Exception e) { fout(); }
    }

    private void fout() { if (dicht) return; dicht = true; melder.mislukt(); vrij(); draad.quit(); }

    private void vrij() {
        if (c != null) { try { c.setPreviewCallbackWithBuffer(null); c.stopPreview(); } catch (Exception e) { /* al gestopt */ } c.release(); c = null; }
        if (vlak != null) { vlak.release(); vlak = null; }
    }

    void sluit() {
        if (dicht) return;
        dicht = true;
        h.post(new Runnable() { @Override public void run() { vrij(); draad.quit(); } });
    }
}
