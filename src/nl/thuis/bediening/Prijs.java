package nl.thuis.bediening;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Uurprijzen van één dag en het goedkoopste aaneengesloten blok daarin. */
final class Prijs {
    final long[] begin;
    final double[] prijs;

    private Prijs(long[] b, double[] p) { begin = b; prijs = p; }

    static String adres(long dag) {
        return "https://public.api.energyzero.nl/public/v1/prices?energyType=ENERGY_TYPE_ELECTRICITY&date=" + new SimpleDateFormat("dd-MM-yyyy", Locale.ROOT).format(dag) + "&interval=INTERVAL_HOUR";
    }

    /** Bij voorkeur de prijs met belasting en btw. */
    static Prijs lees(String t) throws JSONException, ParseException {
        JSONObject j = new JSONObject(t);
        JSONArray l = j.optJSONArray("all_in_with_vat");
        if (l == null || l.length() == 0) l = j.optJSONArray("base_with_vat");
        if (l == null) l = new JSONArray();
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.ROOT);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        long[] b = new long[l.length()];
        double[] p = new double[b.length];
        for (int i = 0; i < b.length; i++) {
            b[i] = f.parse(l.getJSONObject(i).getString("start")).getTime();
            p[i] = Double.parseDouble(l.getJSONObject(i).getJSONObject("price").getString("value"));
        }
        return new Prijs(b, p);
    }

    /** Geeft de plek van het eerste uur van het goedkoopste blok, of -1. Het blok valt tussen de uren van en tot, op één dag. */
    int blok(int uren, int van, int tot) {
        int best = -1;
        double laagst = 0;
        Calendar k = Calendar.getInstance();
        for (int i = 0; i + uren <= begin.length; i++) {
            if (begin[i + uren - 1] - begin[i] != (uren - 1) * 3600000L) continue;
            k.setTimeInMillis(begin[i]);
            int u = k.get(Calendar.HOUR_OF_DAY);
            if (u < van || u + uren > tot) continue;
            double s = 0;
            for (int q = 0; q < uren; q++) s += prijs[i + q];
            if (best < 0 || s < laagst - 1e-9) { best = i; laagst = s; }
        }
        return best;
    }

    double gemiddeld(int i, int uren) { double s = 0; for (int q = 0; q < uren; q++) s += prijs[i + q]; return s / uren; }
}
