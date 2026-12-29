package app;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CardTest {
    @Test void validAndInvalidUpdates() {
        assertFalse(new Board.Card("Invalid","Done",null,-1,0).valid());
        assertFalse(new Board.Card("Invalid","Done",null,0,-1).valid());
        assertFalse(new Board.Card("Invalid","Done",null,0,1_000_000_001).valid());
        assertTrue(new Board.Card("One", "Done").valid());
        assertFalse(new Board.Card("  ", "Done").valid());
        assertFalse(new Board.Card("One", "Unknown").valid());
    }
}
