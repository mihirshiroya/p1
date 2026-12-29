package io.devforge.project;

public record Project(String id, String name, String brief, String stack, String owner,
                      long budgetCents, boolean archived, String createdAt, String role) {}
