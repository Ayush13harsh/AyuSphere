package io.github.ayush13harsh.ayusphere;

import java.net.URI;
import java.util.regex.Pattern;

final class Routes {
    static final String HOST = "ayu-sphere-jade.vercel.app";
    static final String ORIGIN = "https://" + HOST;
    private static final Pattern NUMBER = Pattern.compile("\\+?[0-9]{2,20}");

    static boolean isAppPage(String value) {
        try {
            URI uri = URI.create(value);
            return "https".equalsIgnoreCase(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost())
                    && (uri.getPort() == -1 || uri.getPort() == 443) && uri.getRawUserInfo() == null;
        } catch (IllegalArgumentException | NullPointerException e) {
            return false;
        }
    }

    static String number(String value) {
        String cleaned = value == null ? "" : value.trim().replaceAll("[ ().-]", "");
        return NUMBER.matcher(cleaned).matches() ? cleaned : "";
    }

    private Routes() {}
}
