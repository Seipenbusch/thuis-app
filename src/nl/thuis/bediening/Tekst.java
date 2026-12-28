package nl.thuis.bediening;

final class Tekst {
    private static final String T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    static String basis64(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < b.length; i += 3) {
            int n = (b[i] & 255) << 16 | (i + 1 < b.length ? (b[i + 1] & 255) << 8 : 0) | (i + 2 < b.length ? b[i + 2] & 255 : 0);
            s.append(T.charAt(n >> 18)).append(T.charAt(n >> 12 & 63)).append(i + 1 < b.length ? T.charAt(n >> 6 & 63) : '=').append(i + 2 < b.length ? T.charAt(n & 63) : '=');
        }
        return s.toString();
    }

    private Tekst() {}
}
