---
title: Layout files
summary: The file that puts the entry, the sections, and the symbols at addresses in memory.
---

A layout file tells the build where each section goes in memory. It is not
Wyst source. `wync build` reads it with the `--layout` option. The layout
is a separate file, as `go.mod` is, because the target and not the source
decides the addresses.

## Format

Each line has one declaration. `//` starts a comment. An integer is decimal
or hexadecimal with `0x`, and `_` can separate its digits.

```layout
// The QEMU virt board loads the program at the start of RAM.
entry hello._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0008_0000
section .text:   code   in ram align 16
section .rodata: rodata in ram after .text align 16
section .data:   data   in ram after .rodata align 8
section .bss:    bss    in ram after .data align 16
symbol __stack_top: u64 = 0x4010_0000
symbol __bss_start: u64 = start(.bss)
symbol __bss_end:   u64 = end(.bss)
```

| Declaration | Meaning |
| --- | --- |
| `entry m.f at A` | Function `f` of module `m` is the ELF entry. It must be at address `A`. There is one entry. Each part of `m.f` is a name, as in an import. |
| `region r: readwrite at A size N` | Memory from `A` to `A + N`. A region is `readonly` or `readwrite`. |
| `section s: k in r align N` | A section of kind `code`, `rodata`, `data`, or `bss` in region `r`. `N` is a power of two, and at least 4 for a `code` section. |
| `section s: k in r after t align N` | The section starts at the end of the earlier section `t`, in the same region. |
| `section s: code in r align N functions align M` | Each function of the section starts at a multiple of `M`. The line can also have `after t`. See [Function alignment](#function-alignment). |
| `functions m in s` | Each function of each module whose path starts with `m.` goes in the `code` section `s`. See [Function sections](#function-sections). |
| `symbol n: u64 = v` | A `u64` name that each function can read. `v` is an integer, `start(s)`, `end(s)`, or `@m.f`, the address of function `f` of module `m`. See [Function symbols](#function-symbols). |
| `stack N` | Each stack of the build has `N` bytes. There is at most one `stack`. |

A line can name only a region or a section that an earlier line declares.
Thus a region comes before its sections, and a section comes before each
`after`, `functions` line, `start(s)`, or `end(s)` that names it.

`A`, `N`, `M`, and an integer `v` are integers. Each of them can also be
`m.name`, a `pub` integer constant of module `m` of the build. Thus the
layout and the source use one value, such as the size of a page:

```text
entry kernel.boot._start at kernel.boot.image_start
region ram: readwrite at kernel.boot.image_start size kernel.boot.image_size
section .text: code in ram align kernel.frames.size
stack kernel.stack_size
```

`m` is a module path, as in an import. The module must be in the build:
the entry module, the module of a [function symbol](#function-symbols),
or a module that a module of the build imports. Else
the error is ``module `kernel.frames` is not in the build``. The compiler
gives the value after it checks the source, and then checks the line: an
alignment is a power of two. A layout file has no operators, so the
source computes a value in a constant, such as `kernel.boot.image_start`,
and the layout names it.

## Placement

- A section without `after` starts at the start of its region. The build
  aligns the start of each section up to its alignment.
- Each instruction is 4 bytes, so a `code` section needs an alignment of
  at least 4.
- Each section must fit in its region and must not overlap another
  section. A section whose aligned start would be at or above 2^64 does
  not fit. A `data` or `bss` section must be in a `readwrite` region.
- The order of the lines can be different from the order of the addresses.
- A layout has at most 1024 sections. The error is at the line of the
  first section above the limit.
- For `wync build --raw`, all sections must be in one region, so that the
  [raw image](/docs/elf-output/#raw-image) holds no gap between two
  regions.
- The entry function is first in its section, so that section must start
  at the entry address. The boot starts the entry at EL1 or at EL2, so the
  entry is not in `.el0`, as [Function sections](#function-sections)
  gives.

## Which section holds what

| Section | Holds | Rule |
| --- | --- | --- |
| `.text` | Functions | A `code` section. |
| `.rodata` | The strings and the constant tables that the code outside `.el0` uses, and each string that such a table holds, each string its `u64` length and then its bytes | A `rodata` section, with an alignment of at least 8 when it holds a string, and at least the alignment of each table in it. |
| `.rodata_el0` | The same for the code of `.el0`, as [Constants of EL0](#constants-of-el0) gives | As for `.rodata`. |
| `.data` | Module variables | A `data` section, with an alignment of at least the largest variable. |
| `.vectors` | The exception vector table of EL1 | A `code` section, with an alignment of at least 0x800. |
| `.vectors_el2` | The exception vector table of EL2 | A `code` section, with an alignment of at least 0x800. |
| `.name` | The functions of a line `functions m in .name`, and the functions with `#[section(.name)]` | A `code` section other than `.vectors` and `.vectors_el2`. |

The other sections stay empty. The build always needs `.text`. It needs
another section only when the program puts something in it.

## Function sections

The line `functions m in s` puts the code of each function of each module
whose path starts with `m.` in the section `s`, in place of `.text`. `m`
is a module path, as in an import, and `s` is a `code` section other than
`.vectors` and `.vectors_el2`. Thus `functions drivers in .el0` puts the code of
`drivers.display` and of `drivers.serial.uart` in `.el0`, but not the code
of a module `drivers`.
`#[section]` on a function wins over the line, as
[Sections](/docs/boot-and-exceptions/#sections) gives. An inline function
has no code of its own, but it has the section of its module, as the line
gives, and the EL of that section, as
[Assembly](/docs/assembly/#asm-blocks) gives. The kernel puts the code of
its EL0 modules in `.el0` in this way. A kernel layout has one line for
each topic whose modules its build reads, but `kernel`, so that the page
tables let EL0 execute only these pages. Only the layout of a check image
has `functions checks in .el0`: the build of a product image reads no
module of `checks`, and a line that matches no module is an error.

```wyst drivers/serial/uart.wyst
pub fn start() -> never {
  for {}
}
```

With this layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .el0: code in ram after .text align 16
functions drivers in .el0
symbol __stack_top: u64 = 0x4009_0000
```

the code of `_start` goes in `.text`, and the code of
`drivers.serial.uart.start` in `.el0`. `_start` goes to it with `eret`,
because no call crosses the boundary of `.el0`, as [Calls between
sections](#calls-between-sections) gives:

```wyst
import drivers.serial.uart

#[naked]
pub fn _start() -> never {
  asm(entry in x0 = @uart.start) -> never {
    msr elr_el1, x0
    eret
  }
}
```

A module that two lines match is an error at the second line:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .el0: code in ram after .text align 16
section .serial: code in ram after .el0 align 16
functions drivers in .el0
functions drivers.serial in .serial
symbol __stack_top: u64 = 0x4009_0000
```

```wyst fails
import drivers.serial.uart

#[naked]
pub fn _start() -> never {
  asm(entry in x0 = @uart.start) -> never {
    msr elr_el1, x0
    eret
  }
}
```

```text
check.layout:7:1: error: a second `functions` line for module `drivers.serial.uart`
```

A line that matches no module of the build is also an error, such as
``no module of the build has a path that starts with `drivers.` ``, because
with a wrong path the code stays in `.text` with no other error.

The section of a function gives each rule of EL0 for it, not its module.
The code of a function of `.el0` runs only at EL0, so it makes no address
of memory from an integer, as
[Points of trust](/docs/addresses/#points-of-trust) gives, and it is not
the entry of the layout, an entry of a vector table, or an `#[el2]`
function, as [Sections](/docs/boot-and-exceptions/#sections) gives. A
function that `#[section]` puts in another section has the rules of that
section, also in a module of `.el0`. An entry of the layout in `.el0` is an
error at the line `entry`:

```layout check
entry drivers.serial.uart.start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .el0: code in ram align 16
section .text: code in ram after .el0 align 16
functions drivers in .el0
```

```wyst fails
import drivers.serial.uart
```

```text
check.layout:1:1: error: the entry `drivers.serial.uart.start` is in `.el0`
```

## Function alignment

Without `functions align`, a function starts at the end of the function
before it in its section. A change of one instruction then moves each
function after it to another place in a line of the instruction cache, and
the same code can take another time. With `functions align M`, each function
of the section starts at a multiple of `M`:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 64 functions align 64
symbol __stack_top: u64 = 0x4009_0000
```

`run` then starts 64 bytes after `_start`, which has 16 bytes:

```wyst
#[naked]
pub fn _start() -> never {
  asm(top in x0 = __stack_top) {
    add sp, x0, #0
  }

  run()
}

fn run() -> never {
  for {}
}
```

- `M` is a power of two from 4 to 4096, because the bytes between the
  functions are in the image.
- The section can hold functions: it is a `code` section other than
  `.vectors` and `.vectors_el2`.
- The words between two functions are 0, which is the instruction `udf #0`.
  A CPU that runs one by a defect takes an exception.
- No word comes after the last function, so `end(s)` is the end of its code.

`M` gives the place of a function, and not that of a loop in it. When `M` is
at least the size of a line, a loop is at the same place in a line in each
build, until the code of its function changes. With a smaller `M`, a loop can
go across the border of a line in one build, and not in the next.

The alignment of the section must be at least `M`. With this layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 32 functions align 64
```

the build fails at the line of the section:

```wyst fails
#[naked]
pub fn _start() -> never {
  for {}
}
```

```text
check.layout:3:1: error: section `.text` needs an alignment of at least 0x40
```

## Calls between sections

A function can call a function of another section, but no call crosses
the boundary of `.el0`. A function of `.el0` calls only functions of
`.el0`, also inline ones, and a function of another section does not call
a function of `.el0`. EL0 cannot read the code of another section, and
EL1 cannot execute `.el0`, so such a call would fault when it runs. The
body of an inline function is in the code of each caller, and the
compiler checks it at the EL of its own section, so the call keeps the
body at that EL. With the layout of
[Function sections](#function-sections):

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .el0: code in ram after .text align 16
functions drivers in .el0
symbol __stack_top: u64 = 0x4009_0000
```

```wyst fails
import drivers.serial.uart

#[naked]
pub fn _start() -> never {
  asm(top in x0 = __stack_top) {
    add sp, x0, #0
  }

  uart.start()
}
```

```text
main.wyst:9:8: error: `main._start` of `.text` calls `drivers.serial.uart.start` of `.el0`, but only a function of `.el0` can call a function of `.el0`
```

`@f` is not a call, so code of EL1 starts a thread at a function of
`.el0` with `@f`, as `_start` does above. A layout without a section
`.el0` has no such boundary.

## Constants of EL0

The strings and the constant tables that the code of `.el0` uses go in
`.rodata_el0`, and those of all other code go in `.rodata`. Thus the page
tables of a kernel can keep the constants of EL1 from EL0, and EL1 needs no
page that EL0 can read. Then EL1 can run with PSTATE.PAN 1, where each load
and store of EL1 at such a page is a fault. Two modules use one table:

```wyst tables/scales.wyst
pub const powers: [3]u64 = [1, 10, 100]
```

```wyst drivers/timer.wyst
import tables.scales

pub fn start() -> never {
  if load(@scales.powers[2]) != 100 {
    trap()
  }

  for {}
}
```

With this layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0002_0000
section .text:       code   in ram align 0x4000
section .el0:        code   in ram after .text align 0x4000
section .rodata:     rodata in ram after .el0 align 0x4000
section .rodata_el0: rodata in ram after .rodata align 0x4000
functions drivers in .el0
symbol __timer: u64 = @drivers.timer.start
```

the table `powers` is in both sections, because `_start` also uses it:

```wyst
import tables.scales

#[naked]
pub fn _start() -> never {
  asm(entry in x0 = __timer, power in x1 = load(@scales.powers[1])) -> never {
    msr elr_el1, x0
    eret
  }
}
```

- The section of the code decides, not the module of the constant. No call
  crosses the boundary of `.el0`, so the code of each function is of one
  level.
- A constant that the code of both uses is in both sections. The code of one
  section always gets the same address, so only an address of a table that
  goes from one level to the other can differ from `@table` there. The table
  has two local ELF symbols with its name.
- A string that a table holds is in the section of that table.

When the code of `.el0` uses a constant and the layout has no `.rodata_el0`,
the build fails, because EL0 would fault at the first read in `.rodata`. With
this layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0002_0000
section .text:   code   in ram align 0x4000
section .el0:    code   in ram after .text align 0x4000
section .rodata: rodata in ram after .el0 align 0x4000
functions drivers in .el0
symbol __timer: u64 = @drivers.timer.start
```

the build of the same program fails:

```wyst fails
import tables.scales

#[naked]
pub fn _start() -> never {
  asm(entry in x0 = __timer, power in x1 = load(@scales.powers[1])) -> never {
    msr elr_el1, x0
    eret
  }
}
```

```text
check.layout:1:1: error: the layout has no `.rodata_el0` section
```

## Function symbols

`symbol n: u64 = @m.f` gives `n` the address of the code of function `f`
of module `m`. Each part of `m.f` is a name, as in an import. Thus the
layout can select a function that no source names: two layouts can build
two images from one root file, each with its own first function. Each
target of the kernel has two images, each with its layout: the product
image, and the check image, whose root domain runs the checks of the
kernel and then ends the run. Each kernel layout gives `__root` the entry
of the root domain of its image: the layout of a product image has
`symbol __root: u64 = @system.root.start`, and the layout of a check
image has `symbol __root: u64 = @system.check.start`. No module of the
build imports the module of that entry, so only the line `symbol` makes
the build read it.

- The build reads module `m`, as it reads the module of the entry, and
  each module that `m` imports. No module has to import `m`.
- `f` is a `pub` function with the rules of `@f` in the source: it is
  naked, or it has no parameters and returns `never`, because a CPU or a
  thread starts at the address with no call. An inline function has no
  code of its own, so it has no address.
- The build generates the code of `f` and of each function that `f` can
  reach, as for `@f`. The code goes in the section of `f`, which can be
  `.el0`: the code that reads the symbol makes no call.
- When `f` is not naked, it starts on a new stack, so the line `stack`
  gives the size of its stack, as [Stacks](#stacks) gives. The compiler
  does not check what the code does with the value of the symbol. Thus a
  naked function that reads the symbol and starts `f` must give `f` its
  stack: the build does not make sure that `f` uses no stack, as it does
  for `@f` in a naked function.

With this layout, no module imports `drivers.serial.uart`, and the build
reads it for `__task`:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .el0: code in ram after .text align 16
functions drivers in .el0
symbol __task: u64 = @drivers.serial.uart.start
```

```wyst
#[naked]
pub fn _start() -> never {
  asm(entry in x0 = __task) -> never {
    msr elr_el1, x0
    eret
  }
}
```

The error is at the value of the line `symbol`: a module path that names
no file, a function that the module does not declare, a function that is
not `pub`, an inline function, and a function that is not naked and that
has a parameter or can return. The error of the stack of `f` is there
too, but when code of the build also starts `f` on a new stack, with a
call or `@f`, the error is at that call or `@f`. This layout names a
function that
`drivers.serial.uart` does not declare:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
symbol __task: u64 = @drivers.serial.uart.stop
```

```wyst fails
#[naked]
pub fn _start() -> never {
  for {}
}
```

```text
check.layout:4:22: error: module `drivers.serial.uart` has no function `stop`
```

## Address constants

The build fails when a byte of the memory of an
[address constant](/docs/addresses/#address-constants) is in a region of
the layout. Thus an address constant is never code or read-only data of the
image. With this layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
```

the memory of `own` is in the region `ram`:

```wyst fails
struct State {
  count: u64
}

const state: u64 = 0x4008_8000
const own: @var State = bitcast(state)

#[naked]
pub fn _start() -> never {
  for {}
}
```

```text
main.wyst:6:25: error: the memory of address constant `own` is in region `ram` of the layout
```

The build does not check the first value of a module variable, or an
address in a constant table that is `bitcast` of a constant.

## Section addresses

A [constant table](/docs/constants-and-variables/#constant-tables) can hold
the address of the start of a section: an element or a field `@S` with the
value `bitcast(__a)`, where the layout has `symbol __a: u64 = start(s)`.
The linker writes the address after it places the sections. With this
layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .rodata: rodata in ram after .text align 16
symbol __text_start: u64 = start(.text)
symbol __text_end: u64 = end(.text)
```

`sum` adds the bytes of `.text`:

```wyst
const code_limit: u64 = 0x8000

struct Code {
  bytes: [code_limit]u8
}

const code: [1]@Code = [bitcast(__text_start)]

fn sum() -> u64 {
  const count = __text_end - __text_start
  if count > code_limit { trap() }

  const section = load(@code[0])
  var total: u64 = 0

  for x in @section.bytes[..< count] {
    total += widen(x)
  }

  return total
}

#[naked]
pub fn _start() -> never {
  for {}
}
```

- `s` is a `code` or `rodata` section. A symbol with an integer, `end(s)`,
  or `@m.f`, and an expression with a symbol, such as `bitcast(__a + 4)`,
  are errors.
- `S` is a plain struct that the module of the table declares. It holds no
  address and no `string`, and the address is read-only, so `@var S` is an
  error.
- The section has at least the alignment of `S` in the layout.
- `S` ends in the region of the section, but it can end after the section,
  whose size changes with the code. Thus the code compares the count of the
  bytes with the size of `S`, as `sum` does. The proof of an index gives
  only that the byte is in `S`.

The checker makes the first two tests, and the linker the other two. Each
error is at the value in the source. The end of a section is no such
address:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .rodata: rodata in ram after .text align 16
symbol __text_end: u64 = end(.text)
```

```wyst fails
struct Code {
  bytes: [64]u8
}

const code: [1]@Code = [bitcast(__text_end)]
```

```text
main.wyst:5:25: error: `bitcast` of layout symbol `__text_end` in a constant table gives no @Code, because the symbol is not the start of a section
```

## Stacks

`stack N` gives the size of each stack of the build, in bytes. A function
starts on a new stack when a naked function calls it after it sets `sp`,
or when a function that is not naked or a
[function symbol](#function-symbols) takes its address, so that a thread
can start there. The build fails when such a function can use more than
`N` bytes with its calls, as [the stack](/docs/boot-and-exceptions/#the-size-of-the-stack)
gives. The bytes of a function include its
[local arrays](/docs/constants-and-variables/#local-arrays) and those of
each inline copy in it. A layout without `stack` has no such check.

With this layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .data: data in ram after .text align 8
symbol __stack_top: u64 = 0x4009_0000
stack 32
```

the calls from `run` can use 48 bytes, so the build fails:

```wyst fails
var ticks: u64 = 0

#[naked]
pub fn _start() -> never {
  asm(top in x0 = __stack_top) {
    add sp, x0, #0
  }

  run()
}

fn run() -> never {
  for {
    count()
  }
}

fn count() {
  const before = ticks
  tick()
  ticks = before + 1
}

fn tick() {
  bump()
}

fn bump() {
  ticks += 1
}
```

```text
main.wyst:9:3: error: `main.run` starts on a new stack of 32 bytes, but it can use 48 bytes with its calls, in these frames: `main.run` 0, `main.count` 32, `main.tick` 16, `main.bump` 0
```

`run` returns `never`, so it saves no register. `count` saves `x29`,
`x30`, and `x19`, which keeps `before` during the call, and `tick` saves
`x29` and `x30`. The frames are a multiple of 16 bytes, because `sp` stays
16-byte aligned.

A [call cycle](/docs/functions/#call-cycles) with a limit counts the
frame of each function of the cycle `n` times, with the limit `n` of its
parameter. With the same layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .data: data in ram after .text align 8
symbol __stack_top: u64 = 0x4009_0000
stack 32
```

the three frames of `walk` use 96 bytes, so the build fails:

```wyst fails
var ticks: u64 = 0

#[naked]
pub fn _start() -> never {
  asm(top in x0 = __stack_top) {
    add sp, x0, #0
  }

  run()
}

fn run() -> never {
  for {
    walk(0)
  }
}

const levels: u64 = 3

fn walk(#[below(levels)] level: u64) {
  const before = ticks

  if level < levels - 1 {
    walk(level + 1)
  }

  ticks = before + 1
}
```

```text
main.wyst:9:3: error: `main.run` starts on a new stack of 32 bytes, but it can use 96 bytes with its calls, in these frames: `main.run` 0, `main.walk` 3 times 32
```

## Symbols

Each layout symbol becomes an absolute global symbol of the ELF file. A
function reads a symbol by its name, as `__stack_top` in
[Hello, world!](/docs/hello-world/). The compiler computes each operation
on a symbol with an integer value. A symbol of the start or the end of a
section, or of the address of a function, uses an address that the code
computes when it runs.

A module `const` or `var` cannot use a layout symbol, because the checker
computes its value before the build places the sections. Only an address in
a constant table can be the start of a section, as
[Section addresses](#section-addresses) gives.
