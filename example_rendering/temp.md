---
title: Obsidian Markdown Showcase
aliases:
  - Markdown Reference
  - Formatting Guide
tags:
  - reference
  - markdown
  - obsidian
status: Active
priority: 1
rating: 4.5
completed: false
created: 2026-12-17
updated: 2026-12-17T14:04:02
cssclasses:
  - showcase
---

# Obsidian Markdown Showcase

## 1. Headings

# Heading 1
## Heading 2
### Heading 3
#### Heading 4
##### Heading 5
###### Heading 6

## 2. Text Formatting

Normal text

**Bold text**

*Italic text*

***Bold and italic text***

~~Strikethrough text~~

==Highlighted text==

<u>Underlined text</u>

`Inline code`

**Bold with _nested italic_ text**

==**Bold highlighted text**==

\*Escaped formatting characters\*

## 3. Colored Highlights

==Default highlight==
==🔴Red highlight==
==🟠Orange highlight==
==🟡Yellow highlight==
==🟢Green highlight==
==🔵Blue highlight==
==🟣Purple highlight==

## 4. Colored Text

<span style="color: red;">Red text</span>

<span style="color: orange;">Orange text</span>

<span style="color: green;">Green text</span>

<span style="color: dodgerblue;">Blue text</span>

<span style="color: purple;">Purple text</span>

<span style="background-color: #264653; color: white; padding: 4px 8px; border-radius: 4px;">Custom badge</span>

## 5. Text Sizes and Styles

<small>Small text</small>

<span style="font-size: 24px;">Large text</span>

<span style="font-size: 36px;">Extra large text</span>

<span style="font-family: monospace;">Monospace font</span>

<span style="font-family: serif;">Serif font</span>

<span style="letter-spacing: 4px;">SPACED TEXT</span>

H<sub>2</sub>O

X<sup>2</sup>

<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>

## 6. Text Alignment

<div style="text-align: left;">Left aligned</div>

<div style="text-align: center;">Center aligned</div>

<div style="text-align: right;">Right aligned</div>

## 7. Paragraphs and Line Breaks

This is the first paragraph.

This is the second paragraph.

First line<br>
Second line<br>
Third line

## 8. Horizontal Dividers

---

***

___

## 9. Unordered Lists

- First item
- Second item
- Third item
  - Nested item
  - Another nested item
    - Deeper nested item

## 10. Ordered Lists

1. First step
2. Second step
3. Third step
   4. Substep one
   5. Substep two

## 11. Task Lists

- [ ] Not started
- [x] Completed
- [ ] Parent task
  - [x] Completed subtask
  - [ ] Remaining subtask

### Custom Task Characters

- [/] In progress
- [-] Cancelled
- [?] Question
- [!] Important
- [>] Deferred
- [*] Starred

Custom task icons require a supporting theme or plugin.
Native Obsidian treats non-space characters as checked.

## 12. Blockquotes

> This is a blockquote.
>
> It can span multiple paragraphs.

> Outer quotation
>> Nested quotation
>>> Deeply nested quotation

## 13. All Standard Callout Types

> [!note] Note
> General information and notes.

> [!abstract] Abstract
> A summary of a larger topic.

> [!info] Information
> Helpful background information.

> [!todo] To Do
> Something that needs to be completed.

> [!tip] Tip
> A useful suggestion.

> [!success] Success
> Something completed successfully.

> [!question] Question
> Something that needs clarification.

> [!warning] Warning
> Something to be careful about.

> [!failure] Failure
> Something that did not work.

> [!danger] Danger
> A serious risk or problem.

> [!bug] Bug
> A known issue or defect.

> [!example] Example
> An example of how something works.

> [!quote] Quote
> Knowledge is power.

## 14. Callout Aliases

> [!summary] Summary
> Alias for abstract.

> [!tldr] TL;DR
> Alias for abstract.

> [!hint] Hint
> Alias for tip.

> [!important] Important
> Alias for tip.

> [!check] Check
> Alias for success.

> [!done] Done
> Alias for success.

> [!help] Help
> Alias for question.

> [!faq] FAQ
> Alias for question.

> [!caution] Caution
> Alias for warning.

> [!attention] Attention
> Alias for warning.

> [!fail] Fail
> Alias for failure.

> [!missing] Missing
> Alias for failure.

> [!error] Error
> Alias for danger.

> [!cite] Citation
> Alias for quote.

## 15. Collapsible Callouts

> [!info]+ Expanded by default
> Click the title to collapse this content.
>
> - Supports lists
> - Supports **formatting**
> - Supports [[Internal Links]]

> [!example]- Collapsed by default
> Click the title to reveal this content.

> [!success] Title-only callout

## 16. Nested Callouts

> [!note] Project Overview
> This is the outer callout.
>
> > [!tip] Recommendation
> > This is a nested callout.
>
> > [!warning] Potential Risk
> > Another nested callout.

## 17. Tables

| Name | Status | Priority |
|------|--------|----------|
| Project A | Complete | High |
| Project B | In Progress | Medium |
| Project C | Pending | Low |

### Column Alignment

| Left | Center | Right |
|:-----|:------:|------:|
| Apple | 10 | $25.00 |
| Banana | 20 | $50.00 |
| Orange | 30 | $75.00 |

### Formatted Table

| Feature | Example |
|---------|---------|
| Bold | **Bold** |
| Italic | *Italic* |
| Highlight | ==Important== |
| Code | `console.log()` |
| Link | [[Example Note]] |
| Alias | [[Example Note\|Example]] |
| Status | 🟢 Complete |
| Image | ![[image.png\|50]] |

## 18. Internal Links

[[Example Note]]

[[Example Note|Custom Link Name]]

[[Projects/Example Note]]

[[Example Note#Heading]]

[[Example Note#Heading|Custom Heading Link]]

[[#17. Tables|Jump to Tables]]

[Standard Markdown Link](Example%20Note.md)

## 19. Block References

This paragraph can be individually referenced elsewhere in the vault. ^example-block

[[#^example-block|Link to the paragraph above]]

![[#^example-block]]

## 20. External Links

[Google](https://google.com)

[Obsidian](https://obsidian.md)

<https://obsidian.md>

https://obsidian.md

[Send Email](mailto:hello@example.com)

[Open Obsidian Vault](obsidian://open?vault=MyVault)

## 21. Tags

#project
#reference
#work/meeting
#work/architecture
#personal/ideas
#status/in-progress

## 22. Images

### Local Image

![[image.png]]

### Resized Image

![[image.png|200]]

![[image.png|300x200]]

### External Image

![Sample Image](https://placehold.co/400x200/png)

### Resized External Image

![Sample Image|200](https://placehold.co/400x200/png)

### HTML Image

<img src="https://placehold.co/400x200/png" width="200" style="border-radius: 12px;">

## 23. Embedded Notes and Files

### Entire Note

![[Example Note]]

### Specific Section

![[Example Note#Heading]]

### Specific Block

![[Example Note#^example-block]]

### PDF

![[document.pdf]]

### Specific PDF Page

![[document.pdf#page=3]]

### PDF with Custom Height

![[document.pdf#page=3&height=400]]

### Audio

![[recording.mp3]]

### Video

![[video.mp4]]

### Canvas

![[diagram.canvas]]

### Base Database

![[Projects.base]]

### Specific Base View

![[Projects.base#Active Projects]]

## 24. Embedded Websites

<iframe src="https://example.com" width="100%" height="300"></iframe>

### YouTube Video

<iframe width="560" height="315" src="https://www.youtube.com/embed/M7lc1UVf-VE" allowfullscreen></iframe>

## 25. Code Blocks

### Plain Text

```
This is a plain text code block.
```

### JavaScript

```javascript
const name = "Obsidian";

function greet(name) {
    return `Hello, ${name}!`;
}

console.log(greet(name));
```

### Python

```python
def greet(name):
    return f"Hello, {name}!"

print(greet("Obsidian"))
```

### JSON

```json
{
  "name": "Example",
  "enabled": true,
  "priority": 1,
  "items": ["A", "B", "C"]
}
```

### YAML

```yaml
application:
  name: Example
  enabled: true
  settings:
    port: 8080
    environment: production
```

### SQL

```sql
SELECT name, status
FROM projects
WHERE completed = false
ORDER BY priority;
```

### Bash

```bash
#!/bin/bash
echo "Hello World"
docker compose up -d
```

### Diff

```diff
- const version = 1;
+ const version = 2;
  const enabled = true;
```

## 26. Footnotes

This sentence has a footnote.[^1]

This sentence has a named footnote.[^reference]

This sentence has an inline footnote.^[Additional information.]

[^1]: This is the first footnote.

[^reference]: This is a named reference.

## 27. Hidden Comments

This is visible. %% This is hidden. %%

%%
This is a multiline comment.
It does not appear in Reading view.
%%

<!-- This is an HTML comment. -->

## 28. Mathematical Equations

### Inline Math

The equation $E = mc^2$ describes mass-energy equivalence.

### Fractions

$$
\frac{a+b}{c+d}
$$

### Square Roots

$$
\sqrt{x^2+y^2}
$$

### Quadratic Formula

$$
x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}
$$

### Summation

$$
\sum_{n=1}^{10} n = 55
$$

### Integral

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

### Matrix

$$
\begin{bmatrix}
1 & 2 & 3 \\
4 & 5 & 6 \\
7 & 8 & 9
\end{bmatrix}
$$

### Aligned Equations

$$
\begin{aligned}
x+y &= 10 \\
x-y &= 2 \\
x &= 6 \\
y &= 4
\end{aligned}
$$