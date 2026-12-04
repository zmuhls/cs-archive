#!/usr/bin/env python3
"""Close unclosed triple backtick code fences in comprehensive markdown files.

For each file in output/comprehensive/:
 - Track occurrences of ``` fences.
 - If a page section ends (line '---') while inside a code fence, insert a closing ``` before it.
 - If EOF is reached while inside a code fence, append a closing ``` at the end.

This is a surgical fix to ensure GitHub renders pages correctly.

With --drop-orphans FILE..., do the opposite repair on page-per-section files such as
collections/*.md: where a "## Page N" section holds exactly one bare ``` line, that line is
the closing half of a fence whose opening was stripped earlier. Left in place it opens a
code block that swallows the following pages and stops the table above it from rendering.
The line is replaced with a blank one; sections with paired fences are left alone.
"""

import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
COMP_DIR = PROJECT_ROOT / "output" / "comprehensive"

def fix_file(path: Path) -> bool:
    original = path.read_text(encoding="utf-8")
    lines = original.splitlines()
    out_lines: list[str] = []
    code_open = False

    for line in lines:
        # Count backtick fences in the line and toggle accordingly
        ticks = line.count("```")
        if ticks:
            # Toggle code state for odd counts
            if ticks % 2 == 1:
                code_open = not code_open
            out_lines.append(line)
            continue

        # If we hit a section separator while code fence is open, close it first
        if line.strip() == "---" and code_open:
            out_lines.append("```")
            code_open = False
            out_lines.append(line)
            continue

        out_lines.append(line)

    # Close any remaining open fence at EOF
    if code_open:
        out_lines.append("```")
        code_open = False

    fixed = "\n".join(out_lines) + ("\n" if original.endswith("\n") else "")
    if fixed != original:
        path.write_text(fixed, encoding="utf-8")
        return True
    return False

PAGE_HEADING = re.compile(r"^## Page \d+\s*$")


def drop_orphan_fences(path: Path) -> int:
    """Blank the lone ``` line in each page section that has exactly one. Returns how many."""
    original = path.read_text(encoding="utf-8")
    lines = original.splitlines()
    starts = [i for i, line in enumerate(lines) if PAGE_HEADING.match(line)] + [len(lines)]
    dropped = 0
    for start, end in zip(starts, starts[1:]):
        fences = [i for i in range(start, end) if lines[i].strip() == "```"]
        if len(fences) == 1:
            lines[fences[0]] = ""
            dropped += 1
    if dropped:
        path.write_text("\n".join(lines) + ("\n" if original.endswith("\n") else ""), encoding="utf-8")
    return dropped


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--drop-orphans":
        for name in sys.argv[2:]:
            path = Path(name)
            print(f"{path}: removed {drop_orphan_fences(path)} orphan fence lines")
        return

    changed = []
    for md in sorted(COMP_DIR.glob("*_comprehensive.md")):
        try:
            if fix_file(md):
                changed.append(md.relative_to(PROJECT_ROOT).as_posix())
        except Exception as e:
            print(f"Error fixing {md}: {e}")

    if changed:
        print("Closed unclosed code fences in:")
        for p in changed:
            print(f" - {p}")
    else:
        print("No changes needed.")

if __name__ == "__main__":
    main()

