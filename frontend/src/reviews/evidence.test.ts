import { expect, test } from 'vitest'
import { parsePatch } from './Patch'

test('diff summary excludes metadata lines and keeps added source lines starting with ++', () => {
  const files = parsePatch(`diff --git a/One.java b/One.java
--- a/One.java
+++ b/One.java
@@ -1 +1 @@
-call();
+++n;
diff --git a/two words.md b/two words.md
@@ -0,0 +1,2 @@
+one
+two`)
  expect(files.map(({ path, added, removed }) => [path, added, removed])).toEqual([
    ['One.java', 1, 1], ['two words.md', 2, 0],
  ])
})

test('empty patch has no phantom changes', () => expect(parsePatch('')).toEqual([]))
