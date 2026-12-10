package io.github.ayush13harsh.ayusphere;

import static org.junit.Assert.*;
import org.junit.Test;

public class RoutesTest {
    @Test public void appNavigationUsesItsPublishedOrigin() {
        assertTrue(Routes.isAppPage(Routes.ORIGIN + "/profile"));
        assertTrue(Routes.isAppPage(Routes.ORIGIN + ":443/"));
        assertFalse(Routes.isAppPage("http://" + Routes.HOST));
        assertFalse(Routes.isAppPage(Routes.ORIGIN + ":444/profile"));
        assertFalse(Routes.isAppPage("https://example.org/"));
        assertFalse(Routes.isAppPage(null));
    }
    @Test public void telephoneShortcutsPreserveAnInternationalPrefixOrShortServiceNumber() {
        assertEquals("+919876543210", Routes.number("+91 (98765) 43210"));
        assertEquals("112", Routes.number("112"));
        assertEquals("", Routes.number("operator"));
        assertEquals("", Routes.number("*123#"));
        assertEquals("", Routes.number(""));
    }
}
