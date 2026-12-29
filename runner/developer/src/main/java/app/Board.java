package app;

import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@SpringBootApplication
@RestController
public class Board {
    private final JdbcTemplate db;
    private final String token;

    public Board(JdbcTemplate db, @Value("${editor.token}") String token) {
        this.db = db;
        this.token = token;
    }

    public static void main(String[] args) {
        SpringApplication.run(Board.class, args);
    }

    record Card(String title, String status, String description) {
        Card(String title, String status) { this(title,status,null); }
        boolean valid() {
            return title != null && !title.isBlank() && title.length() <= 200 && status != null
                && (description == null || description.length() <= 1000)
                && List.of("To do", "In progress", "Done").contains(status);
        }
    }

    record Row(long id, String title, String status, String description) {}

    @GetMapping("/cards")
    List<Row> list() {
        return db.query("select id, title, status, description from cards order by id",
            (rs,i) -> new Row(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getString(4)));
    }

    private void authorize(String key, Card card) {
        if (token.isBlank() || !token.equals(key)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (!card.valid()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }

    @PostMapping("/cards") @ResponseStatus(HttpStatus.CREATED)
    void add(@RequestHeader(value="X-Editor",defaultValue="") String key, @RequestBody Card card) {
        authorize(key,card);
        db.update("insert into cards(title,status,description) values (?,?,?)",card.title(),card.status(),card.description());
    }

    @PutMapping("/cards/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void edit(@RequestHeader(value="X-Editor",defaultValue="") String key, @PathVariable long id, @RequestBody Card card) {
        authorize(key,card);
        if (db.update("update cards set title=?,status=?,description=? where id=?",card.title(),card.status(),card.description(),id) != 1)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
