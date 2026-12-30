---
title: Using the compiler
summary: wync build, module paths, errors, exit status, symbols, and byte-identical output.
---

## wync build

To use `wync build`, first [build the compiler](/docs/installation/)
from its private repository.

```sh
wync build <file.wyst> --layout <layout-file> [--raw] [--indexes <file>] -o <output>
```

`wync build` reads the module `<file.wyst>`, the layout file, the module
of the layout entry, the module of each
[function symbol](/docs/layout-files/#function-symbols) of the layout,
and each module that they import. It writes one
static AArch64 ELF executable. With `--raw`, it writes the
[raw image](/docs/elf-output/#raw-image) of the same build in place of the
ELF file. With `--indexes`, it also writes the list of the indexes that
have a [mask](/docs/code-generation/#masks-of-indexes).
[Layout files](/docs/layout-files/) gives the format of the layout file.

## Module paths

The root directory is the directory of `<file.wyst>`, and the module path
of `<file.wyst>` is its name. This name must be a
[name](/docs/syntax/#lexical-forms) that is not a keyword, so
`my-mod.wyst` cannot be a module. The target directory is the directory of
the layout file. `import a.b` names the module in `<root>/a/b.wyst`, or
else in `<target>/a/b.wyst`, and its module path is `a.b`. Each name must
be equal to the name of the directory or the file, also in case. The
exception is `import runtime.semihost`: the compiler supplies this module,
and it reads no file for it.

A module path that names a file in both directories is an error, so a
target module cannot hide a shared module. When the two directories are
one directory, the file is one file.

For `wync build kernel/src/kernel.wyst --layout
kernel/src/targets/qemu_virt/qemu_virt.layout`, the root is `kernel/src/`
and the target directory is `kernel/src/targets/qemu_virt/`:

```text
kernel/
  src/
    kernel.wyst          module kernel
    kernel/
      pages.wyst         module kernel.pages
    system/
      root.wyst          module system.root
    targets/
      qemu_virt/
        qemu_virt.layout entry kernel.boot._start
        kernel/
          boot.wyst      module kernel.boot
          cpus.wyst      module kernel.cpus
        drivers/
          console.wyst   module drivers.console
```

The build reads `<file.wyst>`, the module of the layout entry, the modules
that `<file.wyst>` imports, the module of each function symbol of the
layout, and then each other module that they import, directly or
indirectly, in this order. Thus the build reads the module of a function
symbol as a last import of `<file.wyst>`. Imports can make a cycle. No
module has to import the entry module or the module of a function symbol.
Thus the layout file selects the
target: the shared modules are in `src/`, and each target directory in it
has its layout file and its target modules. The target directory is in
the root, so `targets.qemu_virt.kernel.boot` also names `boot.wyst`. The
build reads each file one time, so a second module path for a file is an
error at its import. Thus import a target module only by its name in the
target, such as `kernel.boot`.

## What the build makes

- The compiler checks every function and every constant. It generates
  code only for the functions that the entry, an exception vector table,
  or a function symbol of the layout can reach, through calls and `@`.
- The image holds only the strings and the constant tables that the code
  of these functions uses, and each string that such a table holds. Thus
  an image that imports a module for one function does not get the data
  of its other functions. An error in a constant that no such code uses
  stays an error, and the build reads the file of each
  [`#[file]`](/docs/constants-and-variables/#files-of-data) constant.
- Each module variable goes in `.data`, with its natural alignment, in
  module and declaration order.
- The output depends only on the source files, the files of the
  [`#[file]`](/docs/constants-and-variables/#files-of-data) constants,
  and the layout file. Two builds of the same input give byte-identical
  files. The file has no time, path, or build number in it.

## Errors

The build stops at the first error and prints one line to standard error:

- A source or layout error is `file:line:col: error: message`.
- A file system error or a file name error is `path: message`, such as
  for a directory that the build cannot read.
- An error that has no source position, such as a branch out of range at
  link time, is the message only.

The exit status is 0 for success, 1 for an error, and 2 for incorrect
arguments.

For an [array index](/docs/index-proofs/#read-an-index-error), the
error gives the required limit and the bound at the use. Here `i` can
be 4. The table ends at index 3.

```wyst fails
fn clear(table: @var [4]u64, cursor: @u64) {
  const i = load(cursor)
  if i <= 4 {
    store(@table[i], 0)
  }
}
```

```text
main.wyst:4:18: error: the index must be less than 4, but the checker proved no tighter bound than index <= 4
```

For a [linear value](/docs/functions/#linear-values) used after a move, the
first position identifies the invalid use. The last position gives the
move. Its file name is the module path with `/` between the names. In this
example, `held` moved on line 15. The call on line 16 cannot use it again.

```text
main.wyst:16:10: error: linear local `held` is used after a path gave it away at main.wyst:15:15
```

## Symbols

The ELF file has a symbol table, so a disassembler shows the names of the
functions:

- The symbol of a function is `module.function`, a function symbol.
- The symbol of a module variable is `module.var`, an object symbol.
- The symbol of a constant table in the image is `module.table`, an
  object symbol. A table that the image does not hold has no symbol.
- The symbol of a vector table is `module.name`, a function symbol of
  0x800 bytes.
- A `pub` item has a global symbol. The other items have local symbols.
- Each layout symbol is an absolute global symbol.

## Looking at the output

Any AArch64 disassembler reads the file. On macOS, `objdump` is part of
the Xcode command line tools:

```sh
objdump -d hello.elf
```

[Code generation](/docs/code-generation/) shows the machine code that each
construct gives, and [ELF output](/docs/elf-output/) describes the file.
