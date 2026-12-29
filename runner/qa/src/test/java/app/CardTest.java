package app;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CardTest {
    @Test void validAndInvalidUpdates() {
        assertTrue(new Board.Card("One", "Done").valid());
        assertFalse(new Board.Card("  ", "Done").valid());
        assertFalse(new Board.Card("One", "Unknown").valid());
    }
}
