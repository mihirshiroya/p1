package io.devforge.run;

import java.util.*;
import java.util.regex.Pattern;
import static io.devforge.run.Checkpoint.Story;

/**
 * Select a supported template from the initial brief. Freeze it before Product
 * writes stories: feedback, model output and later project edits cannot switch it.
 * Checkpoints that predate selection continue to generate the original board.
 */
enum Template {
    BOARD("Project board","card","Create, move and reload task cards",Map.of()),
    EXPENSE("Expense tracker","expense","Track spending in cents and display the total across all expenses",
        Map.of("kind","expense","itemLabel","expense","descriptionLabel","Category",
                "subtitle","Record expenses and track total spending.","accent","#196855")),
    INVENTORY("Inventory tracker","stock item","Count units and flag items with five or fewer units in stock",
        Map.of("kind","inventory","itemLabel","stock item","descriptionLabel","Location",
                "subtitle","Track stock levels and flag items with five or fewer units.","accent","#7551bf"));

    final String title, item, capability;
    final Map<String,String> defaults;

    Template(String title,String item,String capability,Map<String,String> defaults) {
        this.title=title;
        this.item=item;
        this.capability=capability;
        this.defaults=defaults;
    }

    private static final Pattern STOCK=Pattern.compile("(?i)\\b(inventory|inventories|warehouse|stockroom|stock levels?|low[- ]stock|stock counts?|units in stock|stock tracking|skus?)\\b");
    private static final Pattern MONEY=Pattern.compile("(?i)\\b(expenses?|spending|expenditures?|budget tracker|personal finance|receipts?|reimbursements?)\\b");

    static Template select(Activity.Job job) {
        var data=job.data();
        if (data.template==null && data.specs.isEmpty()) {
            String initial=job.brief().split("\\n\\nMaintenance ticket ",2)[0];
            Template chosen=STOCK.matcher(initial).find() ? INVENTORY
                    : MONEY.matcher(initial).find() ? EXPENSE : BOARD;
            data.template=chosen.name();
        }
        return current(data);
    }

    static Template current(Checkpoint data) { return data.template==null ? BOARD : valueOf(data.template); }

    List<Story> stories(String name,List<String> criteria) {
        String entry=switch(this) {
            case BOARD -> "Create cards on the "+name+" board";
            case EXPENSE -> {
                criteria.add("An expense has a non-negative amount recorded in cents and an optional category.");
                criteria.add("Negative amounts are rejected without adding an expense.");
                yield "Log an expense in "+name;
            }
            case INVENTORY -> {
                criteria.add("A stock item has a whole-number count and an optional location.");
                criteria.add("Negative quantities are rejected without adding an item.");
                yield "Register a stock item in "+name;
            }
        };
        var stories=new ArrayList<Story>();
        stories.add(new Story("US-1",entry,criteria));
        stories.add(new Story("US-2","Move a card and keep its progress",List.of(
                "An editor can move a card from To do to In progress or Done.",
                "Reloading the board preserves the updated status.")));
        stories.add(new Story("US-3","Protect the board from unauthorized changes",List.of(
                "Viewers can read cards without an editor key.",
                "A viewer update returns HTTP 403 and leaves the card unchanged.")));
        switch(this) {
            case EXPENSE -> stories.add(new Story("US-4","See total spending across all expenses",List.of(
                "A 125-cent expense and a 250-cent expense total 375 cents on an otherwise empty board.",
                "Moving an expense between columns leaves the total unchanged.")));
            case INVENTORY -> stories.add(new Story("US-4","Find items that need restocking",List.of(
                "Items with five or fewer units are flagged as low stock.",
                "Two items with five and six units give eleven total units and one low-stock item.")));
            case BOARD -> {}
        }
        return stories;
    }

    Map<String,String> customize(Map<String,String> model) {
        var fields=new LinkedHashMap<>(defaults);
        // Restrict the provider to presentation text, never the selected domain or protected tests.
        for (var key:List.of("heading","itemLabel","subtitle","accent","sampleCard","descriptionLabel")) {
            String value=model.get(key);
            if (value==null || value.isBlank()) continue;
            if (this!=BOARD && (key.equals("descriptionLabel") || key.equals("itemLabel"))) continue;
            fields.put(key,value);
        }
        return fields;
    }
}
