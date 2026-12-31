---
title: Boot and exceptions
summary: Naked functions, the stack, code addresses, EL2 functions, the exception vector tables, sections, and semihosting.
---

## Naked functions

`#[naked] fn` has no prologue and no epilogue, so it can run before a
stack exists. The entry of a program is usually naked, because the CPU
starts without a stack.

A naked function returns `never`. It has no frame, so it cannot have a
local (`const` or `var`), a range loop, a string loop, or a loop over
elements, an inline call, or a call to `semihost.test_exit`.

Only a naked function can call a naked function. The call is a branch,
`b`, so the callee gets the registers and the stack as they are, and the
call ends the caller. Thus two naked functions can share code:

```wyst
#[naked]
fn from_el0_sync() -> never {
  asm {
    stp x0, x1, [sp, #-16]!
  }

  save(false)
}

#[naked]
fn from_el0_irq() -> never {
  asm {
    stp x0, x1, [sp, #-16]!
  }

  save(true)
}

#[naked]
fn save(irq: bool) -> never {
  asm {
    stp x2, x3, [sp, #-16]!
  }

  handle(irq)
}

fn handle(irq: bool) -> never {
  for {}
}
```

Each entry saves `x0` and `x1` first, so `save` can take `irq` in `x0`. A
function that is not naked cannot call a naked function, because its
frame would stay on the stack:

```wyst fails
#[naked]
fn entry() -> never {
  for {}
}

fn restart() -> never {
  entry()
}
```

```text
main.wyst:7:3: error: only a naked function can call a naked function
```

## Parameters

A naked function can take parameters in `x0` to `x7`, as a call gives
them, one in each register. Thus a parameter that is a struct, an
`Option`, a [slice](/docs/addresses/#slices), or a
[struct with no fields](/docs/structs/#structs-with-no-fields) is an
error, and so is a [linear](/docs/functions/#linear-values) one, because
the compiler does not check that the lines consume it. A `Result`, an
enum with values, and a parameter of fewer than 64 bits, as the end of
this section gives, are not implemented now. The parameters stay in
these registers, so the function gives them to the call or the `eret`
that ends it:

- Each call in the function takes the parameters, in order, as its
  arguments, and returns `never`. A call that returns can change `x0` to
  `x17`.
- A parameter `_` has no name to give to the call. Thus the named
  parameters come first, in their order, and each argument after them,
  one for each `_`, names no parameter and has no `if` or `match` value.
- A parameter can be only such an argument.
- No `asm` line or input writes the register of a parameter, and no line
  takes an exception, such as `hvc` or `svc`, because the handler can
  change `x0` to `x17`.

```wyst
#[naked]
pub fn _start(boot_args: u64) -> never {
  asm(top in x1 = __stack_top) {
    add sp, x1, #0
  }

  main(boot_args)
}

fn main(boot_args: u64) -> never {
  for {}
}
```

The register of `a` can change before the code of an argument after it, so
such an argument cannot read `a`:

```wyst fails
#[naked]
pub fn _start(_: u64, a: u64, b: u64) -> never {
  run(a, b, a + b)
}

fn run(x: u64, y: u64, z: u64) -> never {
  for {}
}
```

```text
main.wyst:3:13: error: parameter `a` of a naked function can be only an argument of the call that ends the function, in the order of the parameters
```

A naked function has no frame, so a value cannot wait in it while a call
runs. A constant, a layout symbol, a string literal, and a parameter do
not wait, because the code computes them after the call. A module
variable does:

```wyst fails
var count: u64 = 0

#[naked]
pub fn _start() -> never {
  run(count, next())
}

fn next() -> u64 {
  return 1
}

fn run(a: u64, b: u64) -> never {
  for {}
}
```

```text
main.wyst:5:3: error: a naked function has no frame for a value that waits while a call runs
```

An `eret` keeps `x0` to `x7`, so a naked function that ends with `eret`
gives its parameters to the naked function at which `eret` goes. The
statement directly before the `asm` block of the `eret` gives this
function `f` when it writes `@f`, and nothing else, to ELR_EL2 or ELR_EL1,
such as `ELR_EL2.write(ADDRESS = @f)`. The compiler checks that `f` takes
the same parameter types in the same order. A naked function with
parameters needs this write, and its `asm` lines cannot write ELR_EL2 or
ELR_EL1. On the Mac Studio, m1n1 gives the address of `boot_args` in
`x0`, and the entry gives it to EL1 in this way, as
[EL2 functions](#el2-functions) shows.

Here `next` takes only one of the two parameters:

```wyst fails
#[sysreg]
const ELR_EL1: writeonly u64 {
  ADDRESS: u64 at 0..=63
}

#[naked]
pub fn _start(a: u64, b: u64) -> never {
  ELR_EL1.write(ADDRESS = @next)

  asm -> never {
    eret
  }
}

#[naked]
fn next(a: u64) -> never {
  run(a)
}

fn run(a: u64) -> never {
  for {}
}
```

```text
main.wyst:10:3: error: `eret` goes to `next`, which does not take the parameter types of `_start` in the same order
```

The CPU, the boot code, or an `eret` gives the registers of the
parameters of the entry and of a naked function, so a register can have
set bits above the width of the type of its parameter. But each value of
a `u8`, `u16`, or `u32` is at most the highest value of its type, as
[Index proofs](/docs/index-proofs/#what-the-checker-knows) gives. Thus a
parameter of fewer than 64 bits of the entry or of a naked function is
not implemented now: a `u8`, `u16`, or `u32`, an enum, or a `#[bits]`
struct. A plain struct with such a field, an `Option` of such a type, and
an enum with such a value of a variant are also not implemented now as a
parameter of the entry. A `bool` and an `i8` to `i32` can be such a
parameter. Take a `u64`, and narrow it, such as with `truncate`, in a
function that is not naked.

```wyst fails
#[naked]
fn next(core: u32) -> never {
  run(core)
}

fn run(core: u32) -> never {
  for {}
}
```

```text
main.wyst:2:15: error: a parameter of type `u32` of a naked function is not implemented now
```

For the entry, the error is at the `entry` line of the layout:

```wyst fails
pub struct Start {
  core: u8
  boot_args: u64
}

pub fn _start(start: Start) -> never {
  for {}
}
```

```text
check.layout:1:1: error: a parameter of type `Start` of the entry `main._start` is not implemented now
```

## The stack

A naked function sets the stack pointer with an `asm` block before its
first call. Its lines can name `sp` and physical registers, and each input
needs `in xN`:

```wyst
#[naked]
pub fn _start() -> never {
  asm(top in x0 = __stack_top) {
    add sp, x0, #0
  }

  main()
}

fn main() -> never {
  for {}
}
```

`__stack_top` is a symbol of the layout file. The stack grows down from
it.

The CPU starts the entry and each naked function with no stack. A naked
function has no stack until an `asm` block of its body, not of an inner
block, writes `sp`. A function that it calls before then, also in the
inputs of that block, runs with no stack, and so does an entry that is not
naked. A naked function can also start a function `f` that is not naked
with `eret` or as a new CPU, also after it sets `sp`, because `eret` can
change the stack pointer, so `@f` in a naked function also gives `f` no
stack. The compiler makes sure
that such a function, and each function that it calls, uses no stack: it
saves no register, has no stack slot, and does not call `test_exit`. A
function that returns `never` saves no register, and a function keeps ten
values in registers before it puts one on the stack. Thus a naked function
can compute its stack with a call:

```wyst
#[sysreg]
const MPIDR_EL1: readonly u64 {
  Aff0: u8 at 0..=7
}

#[naked]
pub fn _start() -> never {
  asm(top in x0 = __stack_top - cpu() * 0x4000) {
    add sp, x0, #0
  }

  main()
}

fn cpu() -> u64 {
  const mpidr = MPIDR_EL1.read()
  return widen(mpidr.Aff0)
}

fn main() -> never {
  for {}
}
```

A call of a function that uses the stack, before the stack is set, is an
error:

```wyst fails
var ticks: u64 = 0

#[naked]
pub fn _start() -> never {
  count()

  asm(top in x0 = __stack_top) {
    add sp, x0, #0
  }

  for {}
}

fn count() {
  tick()
}

fn tick() {
  ticks += 1
}
```

```text
main.wyst:5:3: error: naked function `main._start` has no stack here, because no `asm` block of its body has written `sp`, but `main.count` uses the stack
```

`count` returns and calls a function, so its prologue saves `x29` and
`x30` on the stack.

## The size of the stack

The line `stack N` of the [layout file](/docs/layout-files/#stacks) gives
the size of each stack. A function starts on a new stack when a naked
function calls it after an `asm` block of its body writes `sp`, and when a
function that is not naked takes its address, because the kernel gives a
thread its stack. The compiler adds the frame of such a function, which
holds the registers that its prologue saves, its stack slots, and the
block of `test_exit`, to the bytes that its deepest call can use. The
build fails when the sum is more than `N`, and the error gives the path of
calls and the bytes of each frame.

The build also fails when a call can come back to a function that did
not return, because such a cycle has no bound, unless the cycle has a
limit of levels, as [Call cycles](/docs/functions/#call-cycles) gives.
The compiler does not use the values of the code, so a condition that
stops the calls at run time does not change the result. With this
layout:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .data: data in ram after .text align 8
symbol __stack_top: u64 = 0x4009_0000
stack 0x1000
```

`ping` and `pong` can fill any stack:

```wyst fails
var turns: u64 = 0

#[naked]
pub fn _start() -> never {
  asm(top in x0 = __stack_top) {
    add sp, x0, #0
  }

  run()
}

fn run() -> never {
  for {
    ping()
  }
}

fn ping() {
  if turns < 10 {
    turns += 1
    pong()
  }
}

fn pong() {
  ping()
}
```

```text
main.wyst:9:3: error: `main.run` starts on a new stack, but the stack has no bound, because a call can come back to `main.ping` before it returns: `main.ping` calls `main.pong`, which calls `main.ping`, and `main.ping` does not have exactly one parameter with a limit
```

The check counts only the frames that the compiler makes. It does not
count what the `asm` lines of a naked function, or of a block with output
`never`, write below `sp`, or a function of a vector table that is not
naked, which runs on the stack that the exception found. Each write of
`sp` that gives a naked function its stack gives a new stack to the
check, also a write such as `sub sp, sp, #256`. So the check does not
count the frames that are on the stack before such a write, as in a
naked function of a vector table for an exception at the current EL.
Thus, when these add nothing to a stack, the stacks of two CPUs can be
next to each other, with no guard page between them.

## Code addresses

`@name` of a function gives its address, a `u64`, so that a CPU or a
thread can start there. `@m.f` gives the address of the `pub` function `f`
of the imported module `m`. No call starts the function, so it is naked,
or it has no parameters and returns `never`. A thread of EL0 starts with
the stack that the kernel gives it, so the function of a thread need not
be naked. A CPU starts with no stack, so its function is naked: in a
function that is not naked, the compiler does not check what the code
does with an address, but it checks the stack of the function at the
address as the stack of a new thread, as [The size of the
stack](#the-size-of-the-stack) gives.

This code starts another CPU at `secondary` with the PSCI call `CPU_ON`:

```wyst
const cpu_on: u64 = 0xc400_0003

#[naked]
fn secondary() -> never {
  asm(top in x0 = __stack_top - 0x4000) {
    add sp, x0, #0
  }

  idle()
}

fn idle() -> never {
  for {
    asm {
      wfi
    }
  }
}

fn start(cpu: u64) {
  asm(function_id in x0 = cpu_on, target in x1 = cpu, entry in x2 = @secondary, context in x3 = 0) {
    hvc #0
  }
}
```

The value of a constant cannot be the address of code, because only the
linker places code.

## EL2 functions

`#[el2] fn` runs at EL2. m1n1 starts a kernel on the Mac Studio at EL2.
The boot code and the per-core setup run at EL2, and then go to EL1 with
`eret`.

- The compiler checks the `asm` lines and the system register accesses of
  an `#[el2]` function for EL2, those of a function in the section `.el0`
  for EL0, and those of each other function for EL1. An inline function
  has the section of its module, as
  [Function sections](/docs/layout-files/#function-sections) gives, so
  it has the same check.
- A function in the section `.el0`, also an inline function of a module
  of `.el0`, cannot have `#[el2]`, because the code of `.el0` runs only at
  EL0, as [Sections](#sections) gives.
- An `#[el2]` function can call only `#[el2]` functions, and only an
  `#[el2]` function can call one, because a callee runs at the EL of its
  caller. A function of a vector table runs at the level of the table, as
  [The exception vector tables](#the-exception-vector-tables) gives.
- An `#[el2]` function accesses the EL1 registers through the `_EL12` and
  `_EL02` names while `HCR_EL2.E2H` is 1, as
  [EL1 registers at EL2](/docs/system-registers/#el1-registers-at-el2)
  gives.
- `@f` of a naked function without `#[el2]` gives the address at which
  `eret` goes to EL1, or to EL0 for a function of `.el0`.
- `_start` reads CurrentEL, because it starts at EL1 when the m1n1
  hypervisor runs the kernel as a guest. At EL1, it writes no EL2
  register, and its `eret` stays at EL1.

```wyst
// EL is the exception level that runs.
#[sysreg]
const CurrentEL: readonly u64 {
  EL: u2 at 2..=3
}

// RW makes EL1 AArch64. m1n1 sets E2H, and the write keeps it, so that
// each register name keeps its meaning at EL2.
#[sysreg]
const HCR_EL2: writeonly u64 {
  RW:  bool at 31
  E2H: bool at 34
}

enum Mode: u4 {
  EL1h = 0b0101
}

#[sysreg]
const SPSR_EL2: writeonly u64 {
  M: Mode at 0..=3
  F: bool at 6
  I: bool at 7
  A: bool at 8
  D: bool at 9
}

#[sysreg]
const ELR_EL2: writeonly u64 {
  ADDRESS: u64 at 0..=63
}

#[sysreg]
const SPSR_EL1: writeonly u64 {
  M: Mode at 0..=3
  F: bool at 6
  I: bool at 7
  A: bool at 8
  D: bool at 9
}

#[sysreg]
const ELR_EL1: writeonly u64 {
  ADDRESS: u64 at 0..=63
}

#[naked]
#[el2]
pub fn _start(boot_args: u64) -> never {
  if CurrentEL.read().EL == 2 {
    HCR_EL2.write(RW = true, E2H = true)
    SPSR_EL2.write(M = .EL1h, F = true, I = true, A = true, D = true)
    ELR_EL2.write(ADDRESS = @el1)

    asm -> never {
      eret
    }
  }

  SPSR_EL1.write(M = .EL1h, F = true, I = true, A = true, D = true)
  ELR_EL1.write(ADDRESS = @el1)

  asm -> never {
    eret
  }
}

#[naked]
fn el1(boot_args: u64) -> never {
  asm(top in x1 = __stack_top) {
    add sp, x1, #0
  }

  main(boot_args)
}

fn main(boot_args: u64) -> never {
  for {}
}
```

## The exception vector tables

`#[vector_table] const name = { entry = function }` declares the exception
vector table of EL1. With `#[el2]`, in either order, it declares the table
of EL2. A program has at most one table of each level.

```wyst kernel/boot.wyst
import runtime.semihost

#[vector_table]
pub const vectors = {
  current_sp0_sync = stop
  current_sp0_irq = stop
  current_sp0_fiq = stop
  current_sp0_serror = stop
  current_spx_sync = fault
  current_spx_irq = stop
  current_spx_fiq = stop
  current_spx_serror = stop
  lower_aarch64_sync = stop
  lower_aarch64_irq = stop
  lower_aarch64_fiq = stop
  lower_aarch64_serror = stop
  lower_aarch32_sync = stop
  lower_aarch32_irq = stop
  lower_aarch32_fiq = stop
  lower_aarch32_serror = stop
}

fn fault() -> never {
  semihost.test_exit(2)
}

fn stop() -> never {
  semihost.test_exit(1)
}
```

- The table has the 16 entries of the Arm architecture, in the order of
  the architecture: `current_sp0`, `current_spx`, `lower_aarch64`, and
  `lower_aarch32`, each with `_sync`, `_irq`, `_fiq`, and `_serror`. Each
  entry is necessary. There is no default.
- Each entry names a function of its module. The function has no
  parameters and returns `never`. It can be naked, but not inline. It runs
  at the level of the table, so a function of the table of EL2 has
  `#[el2]`, and a function of the table of EL1 cannot have it. It is not in
  the section `.el0`, whose code runs only at EL0.
- The table is 0x800 bytes: 16 slots of 0x80 bytes. Each slot is one `b`
  to the function of its entry.
- The table of EL1 goes in the section `.vectors` of the layout, and the
  table of EL2 in `.vectors_el2`. Each must have an alignment of at least
  0x800, and holds only its table.
- `@name` gives the address of the table as a `u64`. If the table is
  `pub`, a module that imports its module as `m` can use `@m.name`.
  Both forms give the address in the copy of the image that runs the code.

Each CPU can install the table of `kernel.boot` with this function.

```wyst
import kernel.boot

fn install() {
  asm(base = @boot.vectors) {
    msr vbar_el1, base
    isb
  }
}
```

`trap()` is the instruction `brk #0`. At EL1 on `SP_EL1`, it takes the
entry `current_spx_sync`.

An entry that is not naked saves no register. Thus an entry that returns
to the interrupted code is naked: an `asm` block saves the registers
first, and an `asm -> never` block restores them and ends with `eret`.
See [Blocks that do not return](/docs/assembly/#blocks-that-do-not-return).

An exception to EL2, such as that of `hvc`, uses the table of EL2, also when
the code that it stops runs at EL1. Here each entry goes with `eret` to a
function of EL1:

```wyst
#[el2]
#[vector_table]
const vectors_el2 = {
  current_sp0_sync = from_el2
  current_sp0_irq = from_el2
  current_sp0_fiq = from_el2
  current_sp0_serror = from_el2
  current_spx_sync = from_el2
  current_spx_irq = from_el2
  current_spx_fiq = from_el2
  current_spx_serror = from_el2
  lower_aarch64_sync = from_el2
  lower_aarch64_irq = from_el2
  lower_aarch64_fiq = from_el2
  lower_aarch64_serror = from_el2
  lower_aarch32_sync = from_el2
  lower_aarch32_irq = from_el2
  lower_aarch32_fiq = from_el2
  lower_aarch32_serror = from_el2
}

enum Mode: u4 {
  EL1h = 0b0101
}

#[sysreg]
const SPSR_EL2: writeonly u64 {
  M: Mode at 0..=3
  F: bool at 6
  I: bool at 7
  A: bool at 8
  D: bool at 9
}

#[sysreg]
const ELR_EL2: writeonly u64 {
  ADDRESS: u64 at 0..=63
}

#[sysreg]
const VBAR_EL2: writeonly u64 {
  ADDRESS: u64 at 0..=63
}

#[el2]
pub fn install_el2() {
  VBAR_EL2.write(ADDRESS = @vectors_el2)
}

#[naked]
#[el2]
fn from_el2() -> never {
  SPSR_EL2.write(M = .EL1h, F = true, I = true, A = true, D = true)
  ELR_EL2.write(ADDRESS = @stopped)

  asm -> never {
    eret
  }
}

#[naked]
fn stopped() -> never {
  trap()
}
```

An entry of the table of EL2 that names a function with no `#[el2]` is an
error:

```wyst fails
#[el2]
#[vector_table]
const vectors_el2 = {
  current_sp0_sync = stop
}

fn stop() -> never {
  trap()
}
```

```text
main.wyst:4:22: error: function `stop` has no `#[el2]`, so it cannot be an entry of the vector table of EL2
```

## Sections

`#[section(.name)]` puts the code of a function in the section `.name` of
the layout, in place of `.text`. `.name` must be a code section other than
`.vectors` and `.vectors_el2`. An inline function has no code of its own, so
it cannot have `#[section]`, but it has the section of its module.

```wyst
#[section(.el0)]
pub fn spin() -> never {
  for {}
}
```

The layout line `functions m in s` puts the code of each function of each
module whose path starts with `m.` in the section `s`, as
[Function sections](/docs/layout-files/#function-sections) gives.
`#[section]` on a function of such a module wins over the line. A
kernel layout has a line `functions m in .el0` for each topic `m` of the
kernel whose modules its build reads, but `kernel`, such as
`functions shell in .el0`, so that the page tables let EL0 execute only
the code of the EL0 modules. Only the layout of a check image has
`functions checks in .el0`, because the build of a product image reads no
module of `checks`. No call crosses
the boundary of `.el0`, as [Calls between
sections](/docs/layout-files/#calls-between-sections) gives.

The section of a function gives EL0, not its module. The code of
`.el0` runs only at EL0, so a function of `.el0` is not the entry of the
layout or an entry of a vector table, and it cannot have `#[el2]`. The
error of `#[el2]` is at the attribute:

```wyst fails
#[el2]
#[section(.el0)]
fn hold() -> never {
  trap()
}
```

```text
main.wyst:1:3: error: function `hold` is in `.el0`, so it cannot have `#[el2]`
```

## Semihosting

`import runtime.semihost` gives a module that the compiler supplies for
tests on QEMU. It has no source file and one function:
`semihost.test_exit(code: u8) -> never`. It stops QEMU with exit status
`code`, through the semihosting call `SYS_EXIT` (`hlt #0xf000`). If the
call returns, the CPU waits in a `wfe` loop.

QEMU must run with `-semihosting-config enable=on`. See
[Running on QEMU](/docs/qemu/).
