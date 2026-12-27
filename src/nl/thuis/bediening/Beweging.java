package nl.thuis.bediening;

import java.util.Arrays;

/** Vergelijkt opeenvolgende, sterk verkleinde beelden. Er wordt nooit een beeld bewaard of verstuurd. */
final class Beweging {
    static final int KX = 24, KY = 18;
    private int[] vorig = null;
    private boolean eerder = false;
    private final double deel;

    /** Deel van het beeld dat moet veranderen: iemand dichtbij vult meer van het beeld. */
    Beweging(boolean dichtbij) { deel = dichtbij ? 0.10 : 0.035; }

    static int[] verklein(byte[] y, int w, int h) {
        int[] uit = new int[KX * KY];
        int bw = w / KX, bh = h / KY;
        for (int r = 0; r < KY; r++) for (int k = 0; k < KX; k++) {
            int som = 0, n = 0;
            for (int j = r * bh; j < (r + 1) * bh; j++) for (int i = k * bw; i < (k + 1) * bw; i++) { som += y[j * w + i] & 255; n++; }
            uit[r * KX + k] = som * 16 / Math.max(1, n); // zestienden, voor een fijner verschil in het donker
        }
        return uit;
    }

    private static double midden(double[] l) { double[] s = l.clone(); Arrays.sort(s); return s[s.length / 2]; }

    boolean zie(byte[] y, int w, int h) {
        int[] nu = verklein(y, w, h), was = vorig;
        vorig = nu;
        if (was == null) return false;
        int n = nu.length, anders = 0;
        long som = 0;
        double[] f = new double[n], v = new double[n];
        for (int i = 0; i < n; i++) { f[i] = (nu[i] + 16.0) / (was[i] + 16.0); som += nu[i]; }
        double maat = midden(f);                             // de camera die zelf lichter of donkerder wordt telt niet mee
        for (int i = 0; i < n; i++) v[i] = Math.abs(nu[i] + 16 - (was[i] + 16) * maat);
        double grens = Math.max(16 * Math.max(3.5, 0.09 * som / n / 16), 4 * midden(v)); // ruis telt ook niet mee
        for (int i = 0; i < n; i++) if (v[i] > grens) anders++;
        double d = anders / (double) n;
        boolean raak = d >= deel, zeker = d >= deel * 2 || raak && eerder;
        eerder = raak;
        return zeker;
    }
}
