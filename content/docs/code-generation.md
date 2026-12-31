---
title: Code generation
summary: The machine code that each construct gives, and the registers that the compiler uses.
---

The compiler writes A64 instruction words directly. This page tells what
each construct costs, so that a reader can know the machine code from the
source.

## The rule

Compiler work may be hidden; runtime behavior may not. The compiler keeps
values in registers when it can, so it adds few loads, stores, and copies
of its own. It keeps each call, branch, and device or system register
access that the source has, in order.

## An example

This is `init` from [Hello, world!](/docs/hello-world/):

```wyst fragment
fn init() {
  uart.CR.write(UARTEN = false, TXE = false, RXE = false)
  for uart.FR.read().BUSY {}
  uart.LCR_H.write(FEN = false)
  uart.IBRD.write(DIVINT = 13)
  uart.FBRD.write(DIVFRAC = 1)
  uart.LCR_H.write(FEN = true, WLEN = 3)
  uart.CR.write(UARTEN = true, TXE = true, RXE = false)
}
```

`objdump -d hello.elf` shows its machine code:

```text
4008006c: d2a1200b  mov   x11, #0x9000000
40080070: b900317f  str   wzr, [x11, #0x30]
40080074: b9401969  ldr   w9, [x11, #0x18]
40080078: 371fffe9  tbnz  w9, #0x3, 0x40080074
4008007c: b9002d7f  str   wzr, [x11, #0x2c]
40080080: d28001a9  mov   x9, #0xd
40080084: b9002569  str   w9, [x11, #0x24]
40080088: d2800029  mov   x9, #0x1
4008008c: b9002969  str   w9, [x11, #0x28]
40080090: d2800e09  mov   x9, #0x70
40080094: b9002d69  str   w9, [x11, #0x2c]
40080098: d2802029  mov   x9, #0x101
4008009c: b9003169  str   w9, [x11, #0x30]
400800a0: d65f03c0  ret
400800a4: d50330ff  sb
```

- The UART base goes in `x11` one time, because the function uses it more
  than one time.
- Each register write is one `str` with the offset of the register. A
  write of the constant 0 stores `wzr`.
- The loop on `BUSY` is one `ldr` and one `tbnz`, which tests bit 3.
- The compiler computes the value of each write from its fields:
  `FEN = true, WLEN = 3` is `0x70`.
- `init` makes no call and has no home in `x19` to `x28` or on the stack,
  so it has no prologue. Its epilogue is `ret` and [its
  `sb`](#the-word-after-ret-and-eret).

## Registers

| Registers | Use |
| --- | --- |
| `x0` to `x7` | Parameters. A [slice](/docs/addresses/#slices) parameter takes two registers, as its argument does: its address, and then its length. A [struct value](/docs/structs/#struct-values) takes one register for each field, in the order of the declaration, and a field that is a struct takes the registers of its own fields there. A [struct with no fields](/docs/structs/#structs-with-no-fields) takes no register, so the next parameter takes its register. |
| `x0` | A value result or an address result. |
| `x0` to `x7` | A struct result: `xk` is register k of the value, in the order of a struct parameter. |
| `x0` to `x7` | An `Option` result: `x0` is 0 for `.None` and not 0 for `.Some`, 1 for `.Some(v)`, and the value of `.Some` is in `x1`, or from `x1` for a struct, a slice, or an enum with values. A `Result` result: `x0` is 0 for `.Err` and 1 for `.Ok`, and the value of `.Ok` is from `x1`, and that of `.Err` in `x1`, so `?` on a call returns `x0` and `x1` of the call with no move. `return .None` sets only `x0`. In a function with [masks](#masks), `return .None` also sets each register of the value to 0, and `?` on a call writes these zeros too, or gives the value of `.Err` its mask. The result of an enum with values: `x0` is the tag, and `x1` is the value of the variant. A slice result: `x0` is the address, and `x1` is the length. |
| `x9` to `x17` | Expression values: `x9` at depth 0, `x10` at depth 1, and so on. An expression deeper than `x17` is an error. Also the homes that hold no value at a call. |
| `x18` | Not used. |
| `x19` to `x28` | Homes of locals, loop values, and values that wait while a call runs. A callee saves them, so a home there keeps its value at a call. |
| `x29`, `x30` | The frame pointer and the return address. |

Each local has a home, and so do the end of a range loop and the cursor
and the end of a string loop. A home holds a value only in a part of the
code, and another home can take its place after that part:

- The home of a local holds its value in the span of the local: from the
  statement that gives the local its first value to the last statement
  that reads or writes it, in the innermost block that has each of these
  statements. A loop in that block that reads the local is one statement,
  so the home holds the value in each pass.
- The home of a parameter holds its value from the entry to the last
  statement that reads the parameter.
- The home of a value that waits while a call runs is free after its
  statement. The homes of a loop are free after the loop, and the homes
  of a copy of an inline body are free after the copy.

The places of the homes are the scratch registers, `x19` to `x28`, and
8-byte stack slots. A `bl` can change each scratch register, and so can
an `asm` block with a line that can go to an exception handler, such as
`svc` or `hvc`. Thus a home takes a scratch register only when it holds
no value at a `bl` and at such a block. It takes the lowest free scratch
register above the registers that the expressions and the `asm` blocks
use while the home holds a value. The code of the first value of a local
does not count: the home of `const x = f()` holds no value at that `bl`.
Each other home takes the next register from `x19`, after the registers
there of the `asm` blocks, and then a stack slot. In a function without a
`bl` and without such a block, each home can be a scratch register.

The homes that the code uses most get the places first: each read and
each write of a home counts 8 to the power of the loops around it. A use
in a block of an `if` or of a `match` counts half for each such block
around it, because the block runs only on some paths. Thus the locals of
an inner loop are in registers before a local that the code uses one
time.

```wyst
var total: u64 = 0

fn same(value: u64) -> u64 {
  total += value
  return value
}

fn chain(a: u64, b: u64) -> u64 {
  const first = same(a)
  const second = same(b) + first
  const third = same(second)
  const last = same(third) + second
  return last * last
}
```

```text
40080020: a9bf7bfd  stp   x29, x30, [sp, #-16]!
40080024: 910003fd  mov   x29, sp
40080028: a9bf53f3  stp   x19, x20, [sp, #-16]!
4008002c: a9bf7ff5  stp   x21, xzr, [sp, #-16]!
40080030: aa0103f5  mov   x21, x1
40080034: 94000010  bl    0x40080074
40080038: aa0003f3  mov   x19, x0
4008003c: aa1503e0  mov   x0, x21
40080040: 9400000d  bl    0x40080074
40080044: 8b130014  add   x20, x0, x19
40080048: aa1403e0  mov   x0, x20
4008004c: 9400000a  bl    0x40080074
40080050: aa0003f3  mov   x19, x0
40080054: 94000008  bl    0x40080074
40080058: 8b14000b  add   x11, x0, x20
4008005c: 9b0b7d60  mul   x0, x11, x11
40080060: a8c17ff5  ldp   x21, xzr, [sp], #16
40080064: a8c153f3  ldp   x19, x20, [sp], #16
40080068: a8c17bfd  ldp   x29, x30, [sp], #16
4008006c: d65f03c0  ret
40080070: d50330ff  sb
```

`first` is in `x19` and `second` in `x20`. No statement after the second
one reads `first`, so `third` takes `x19`. No call comes after the code of
the first value of `last`, so `last` is in the scratch register `x11`,
and the function saves no register for it.

A read of a home in a stack slot is one `ldr` to a scratch register, and
a write is one `str`. After the `ldr` or the `str`, the register holds a
copy of the slot, and the next read of the slot uses the copy, with no
`ldr`. A copy ends at an instruction that can write its register, at a
label, at a call, and at an `asm` block.

A `mov` of a register A to a register B directly after the `mov` of B to
A is not in the code, because B has the value already.

A call can change `x0` to `x17`. Thus in `load(p) + f()`, the value of
`load(p)` waits in a home while `f` runs, and so does each argument before
the last argument with a call. A constant, a layout symbol, an operation
on constants and layout symbols with an integer value, a string literal,
or a local does not wait, because no call changes it: the code computes it
after the call. No scratch register holds a value while the code computes
an argument or a value that waits, so each starts at depth 0. An `asm`
block is a call for this rule, because it puts its inputs in the scratch
registers from `x9`, and an `svc` or an `hvc` can change `x0` to `x17`.
An input without `in` whose value is a local with a home in a register
can be in that register, with no move, as
[Registers](/docs/assembly/#registers) of Assembly gives, and a `u64`
output can be in the register that its value goes to, as
[Outputs](/docs/assembly/#outputs) of Assembly gives.

The home of parameter N is its argument register `xN` when no code that
can run after a change of `xN` reads the parameter. Such a home needs no
move and no saved register. A `bl` changes `x0` to `x17`. A value or a
move that the code puts in `x0` to `x7` changes the register, such as the
value of `return`, the move of an argument of a call, or the move of an
`asm` input to its `in xN` register.
A `scratch` operand of an `asm` block there, and an `in xN` input that a
post-index form moves, change it before the block reads its inputs. The
lines of a block read an input in the home of a parameter after the
moves of the other inputs. The output of a block in `xN` changes it after
these reads, because no line after the line that first writes the output
reads an operand in `xN`. A line that can go to an exception handler,
such as `svc`, changes `x0` to `x17`. A move to the same register is no
change. A change counts for each
read on a path from it, and the blocks of an `if` are different paths:

```wyst
fn least(a: u64, b: u64) -> u64 {
  return if a < b { a } else { b }
}
```

```text
40080020: eb01001f  cmp   x0, x1
40080024: 54000042  b.hs  0x4008002c
40080028: 14000002  b     0x40080030
4008002c: aa0103e0  mov   x0, x1
40080030: d65f03c0  ret
40080034: d50330ff  sb
```

`a` stays in `x0`, so the first block needs no move, and the move of `b`
to `x0` in the second block does not change `a` on the path of the first
block. A path in a loop goes on to the next pass, so a change in the loop
counts for each read in the loop. A parameter that code can read after a
change moves first to a home in another register or on the stack, one
time, at the start of the function. A call of a naked function is a `b`,
which does not come back, so it is no change.

A parameter with such a home is also in `xN` until a word changes `xN`.
While no change of `xN` can come before a word, a value of the parameter
that goes to `xN` is there already, and makes no move: argument N of a
call, or for parameter 0 the value of `return`.

```wyst
var total: u64 = 0

fn add(a: u64, b: u64) {
  total += a + b
}

fn once(a: u64, b: u64) {
  add(a, b)
}

fn twice(a: u64, b: u64) {
  add(a, b)
  add(b, a)
}
```

```text
once:
4008002c: a9bf7bfd  stp   x29, x30, [sp, #-16]!
40080030: 910003fd  mov   x29, sp
40080034: 94000011  bl    0x40080078
40080038: a8c17bfd  ldp   x29, x30, [sp], #16
4008003c: d65f03c0  ret
40080040: d50330ff  sb

twice:
40080044: a9bf7bfd  stp   x29, x30, [sp, #-16]!
40080048: 910003fd  mov   x29, sp
4008004c: a9bf53f3  stp   x19, x20, [sp, #-16]!
40080050: aa0003f3  mov   x19, x0
40080054: aa0103f4  mov   x20, x1
40080058: 94000008  bl    0x40080078
4008005c: aa1403e0  mov   x0, x20
40080060: aa1303e1  mov   x1, x19
40080064: 94000005  bl    0x40080078
40080068: a8c153f3  ldp   x19, x20, [sp], #16
4008006c: a8c17bfd  ldp   x29, x30, [sp], #16
40080070: d65f03c0  ret
40080074: d50330ff  sb
```

`once` reads no parameter after its `bl`, and `add` takes each one in its
register, so `once` moves and saves no register but `x29` and `x30`.
`twice` reads `a` and `b` after the first `bl`, so each moves to its home
one time. The first call takes them in `x0` and `x1`, with no move back.
A call in a loop moves such a parameter back in each pass, because each
pass after the first one comes after a `bl`.

A `const` whose value is a local shares the home of that local when no
code changes either of them. Such a `const` makes no code and takes no
register. The value is a local, or a `widen` or a `bitcast` of it that
makes no code: `widen` of a `u32` to a `u64`, or `bitcast` of a `u64` to
an `i64`, to an address, or to a `#[bits]` struct. The register of a `uN`
value has no set bit above bit N - 1, and that of an `iN` value has a
copy of bit N - 1 in each bit above it, so the wider value has the same
register. A cast that makes code is another value, with its own home:
`widen` of a field of a `#[bits]` struct, `truncate` to a type with fewer
bits, and `bitcast` of a `u32` to an `i32`. An assignment changes a
`var`, so a `var` shares no home, and a `const` whose value is a `var`
has its own home. A cast of a cast and two casts of one value are in one
home. When the value is a parameter, each read of the `const` is a read
of the parameter:

```wyst
#[bits]
struct Size: u64 {
  WIDTH:  u32 at 0..=31
  HEIGHT: u32 at 32..=63
}

var total: u64 = 0

fn add(value: u64) {
  total += value
}

fn typed(whole: u64) {
  const size: Size = bitcast(whole)
  add(widen(size.WIDTH))
}

fn kept(whole: u64) -> Size {
  const size: Size = bitcast(whole)

  add(1)

  return size
}

fn largest() -> Size {
  const size = asm -> result: Option<u64> {
    svc #1
  } else { trap() }
  return bitcast(size)
}
```

```text
typed:
40080038: a9bf7bfd  stp   x29, x30, [sp, #-16]!
4008003c: 910003fd  mov   x29, sp
40080040: d3407c00  ubfx  x0, x0, #0, #32
40080044: 9400000f  bl    0x40080080
40080048: a8c17bfd  ldp   x29, x30, [sp], #16
4008004c: d65f03c0  ret
40080050: d50330ff  sb

kept:
40080054: a9bf7bfd  stp   x29, x30, [sp, #-16]!
40080058: 910003fd  mov   x29, sp
4008005c: a9bf7ff3  stp   x19, xzr, [sp, #-16]!
40080060: aa0003f3  mov   x19, x0
40080064: d2800020  mov   x0, #0x1
40080068: 94000006  bl    0x40080080
4008006c: aa1303e0  mov   x0, x19
40080070: a8c17ff3  ldp   x19, xzr, [sp], #16
40080074: a8c17bfd  ldp   x29, x30, [sp], #16
40080078: d65f03c0  ret
4008007c: d50330ff  sb

largest:
4008009c: d4000021  svc   #0x1
400800a0: b5000040  cbnz  x0, 0x400800a8
400800a4: d4200000  brk   #0
400800a8: aa0103e0  mov   x0, x1
400800ac: d65f03c0  ret
400800b0: d50330ff  sb
```

In `typed`, `size` is in `x0` with `whole`, so the `ubfx` reads `x0`.
`kept` reads `size` after its `bl`, so `whole` moves to `x19` one time,
and `size` is there.

The value of `const size = asm … else { … }`, with an `asm` block that
gives an `Option<u64>`, is in `x1` after the block. `x1` is the home of
the local, with no move and no saved register, when no code that can run
after a change of `x1` after the block reads the local, as for a
parameter in its argument register. This applies in a function that has
one such statement, has no parameter in `x1`, and is not inline. Else the
local has a home in another register or on the stack. Thus `largest` is
five instructions.

A naked function has no frame, so the home of its parameter N is `xN`. A
call in it takes these parameters in order, so each argument is already in
its register. After a parameter `_`, the call moves each named parameter to
a lower register, from the first to the last, and then makes the other
arguments. A call of a naked function puts its arguments in `x0` to
`x7`, as each call does, and is then one `b`, because the callee does not
return.

An operation on a `uN` value with N below 64 clears the bits above N after
`+`, `-`, `*`, `~`, and `<<`, with one `ubfx`. `+`, `*`, and `<<` by a
constant have no `ubfx` when the result cannot have a set bit above N.
The compiler knows the number of bits that holds a value from its
instructions: the size of a load or of a device register read, the bits
of a constant, the width of a field, and the bits that `>>` by a constant
or `&` leaves. A sum has at most one bit more than its wider operand, and
a product at most the bits of its two operands together. Thus, for the
`u8` loads `a` and `b`, the `u16` sum `widen(a) + widen(b)` is one `add`.

## Frames

A function that is not naked starts with this code, then moves each
parameter that is not in its argument register to its home:

```text
stp x29, x30, [sp, #-16]!
mov x29, sp
stp x19, x20, [sp, #-16]!
sub sp, sp, #size
```

There is one `stp` for each pair of home registers that the function uses,
and `size` is the stack slot area, rounded up to 16 bytes. The area has the
stack slots of the homes and then the
[local arrays](/docs/constants-and-variables/#local-arrays), each in whole
slots of 8 bytes. Arrays of blocks that do not overlap use the same slots.
The statement of an array writes 0 in its slots, with `stp xzr, xzr` for
each 16 bytes, or with the code of a `store` of `[]` for an array that ends
more than 512 bytes after `sp`. The address of an array is `sp` plus an
offset, and a load or a store at a constant offset has `sp` as its base. A
`sub` holds at most 4095, so a slot area larger than 4095 bytes is an error.
The epilogue restores the pairs and ends with `ret` and [its
`sb`](#the-word-after-ret-and-eret). Only a frame with a slot area first moves
`sp` back to the last pair.

Two kinds of function save no registers:

- A function that returns `never`. Control does not come back to its
  caller. Its prologue is only the `sub`.
- A function without a `bl`, without homes in `x19` to `x28` or on the
  stack, and without a local array. It has no prologue, and its epilogue is
  `ret` and `sb`. A parameter in its argument register is no such home, so a
  function whose `svc` comes after its last read of a parameter can save no
  register.

An inline function runs in the frame of its caller. A parameter takes
the home of an argument that is a local, because no code changes a
parameter. A `const` of the body whose value is a parameter takes the
home of the parameter too, as each `const` whose value is a local does,
so it makes no code: `widen(color)` of a `u32` parameter to a `u64` is in
the home of `color`. A `var` keeps its own home, because an assignment
can change it. The other parameters and locals get
new homes in each copy. The homes of a copy are free after it, and so are
the homes of a loop after the loop, so the next copy takes them.

When the last statement of the body is its one `return`, the value of
that `return` is the value of the copy, and the `return` makes no branch.
The code of the value puts it in the register that the value of the call
goes to: the home of the local of a `const`, a `var`, or an assignment,
the register of an argument, or `x0` for a `return`. Thus
`const s = square(a)`, with the body `return x * x`, is one `mul` to the
home of `s`. A value that is a local, of the body or of the caller, is in
the register of its home, with no `mov`. A value of two or more registers
is in `x0` to `x7`, as the result of a call is.

A body with a `return` before its last statement puts the value of each
`return` in one register, and each `return` but the last then branches to
the end of the copy. For a result of one register, that register is the
home of the local, the register of the argument, or `x0`, as above. Else
the value is in `x0` to `x7`.

Thus a copy of `keep` makes no instruction:

```wyst
#[bits]
pub linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

var total: u64 = 0

#[inline]
pub fn keep(frame: xfer Frame) -> u64 {
  const address = frame.ADDRESS
  _ = frame

  return address
}

fn add(frame: xfer Frame) {
  total = keep(xfer frame) + total
}
```

In `add`, the `add` instruction reads the home of `frame`. A `return` of
the copy moves the home to `x0`, and an argument moves it to its
register.

A call of an inline function has no copy when the function has one
parameter of one register, and its body is only a `return` of that
parameter. The function can also have parameters of a struct with no
fields, which take no register. The `return` can also give a field that
fills the parameter, or `widen`, `bitcast`, or a `#[bits]` literal of the
parameter that makes no code. The compiler puts the argument in the place
of the call. Thus the call has the code of its argument, and it adds no
home and no `mov`. The argument runs one time, in the position of the
call, and each rule of this page applies to it, such as the order of the
arguments of a call. `_ =` of such a call makes no code when its argument
is a local. The rule examines only the body in the source, so a function
whose `return` gives a call of such a function has a copy. Thus a call of
`kept` has the code of a literal:

```wyst
#[bits]
pub linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

struct Thread {
  stack: u64
}

var total: u64 = 0

#[inline]
pub fn kept(address: u64) -> Frame {
  return { ADDRESS = address }
}

fn free(domain: u64, frame: xfer Frame) {
  total = domain + frame.ADDRESS
  _ = frame
}

fn release(domain: u64, thread: @Thread) {
  free(domain, kept(load(@thread.stack)))
}
```

`release` reads no parameter after its `bl`, so `domain` stays in `x0`
and `thread` in `x1`, and the arguments of `free` in `release` are one
word:

```text
ldr   x1, [x1]
```

This is also the code of `free(domain, { ADDRESS = load(@thread.stack) })`.
The `ldr` puts the argument of `kept` directly in `x1`.

## Costs

| Source | Machine code |
| --- | --- |
| A constant | One `movz`, then one `movk` for each other halfword that is not 0. Or `movn` and `movk`, when more halfwords are `0xffff`. A register that holds the constant already gives it with no instruction, as [Constants in registers](#constants-in-registers) gives. |
| An operator on literals and module constants | No code of its own: the compiler computes the result, which is one constant. A constant condition keeps its branch: `mov`, then `cbz` or `cbnz`. |
| A register `read` or `write` | One `ldrb`, `ldrh`, `ldr`, `strb`, `strh`, or `str` with a base register and the offset. A device base that the function uses only one time adds the code of a constant. A device of an array adds one shifted `add` for the index, and a register of a bank adds one shifted `add` for its index. A big-endian register adds one `rev16` or `rev`, except in a write of a constant, which the compiler reverses itself. |
| A system register `read` or `write` | One `mrs` or `msr`. |
| A field read | One `ubfx`. A field at bit 0 that fills its value adds no code: a field of 64 bits, `VALUE: u32 at 0..=31` in a `u32` register, or a field of N bits of a value that has no set bit above N. |
| A field write | One `lsl` or `orr` for each field value that is not a constant. The fixed fields and the constant values make one constant. One `orr` adds it when it fits in the instruction. If it does not fit, the code of the constant and one `orr` add it. A write of only constants is one constant. |
| `load`, `store` | One `ldrb`, `ldrh`, `ldr`, `strb`, `strh`, or `str`, which takes a part of its address, as [Addresses of loads and stores](#addresses-of-loads-and-stores) gives. A big-endian field adds one `rev16` or `rev`, except in a store of a constant, which the compiler reverses itself. At an [address constant](/docs/addresses/#address-constants), the compiler adds the offset to the constant. An index of an element whose size is not a power of two adds `mov` and `mul`. |
| `store` at an array of `load` of an array or of `[]` | `ldp` and `stp` for each 16 bytes, from the last byte to the first, and `ldr` and `str` for a rest of 8, 4, 2, and 1 bytes. `[]` has only the `stp` and `str` of `xzr`. An array of more than 256 bytes, or 512 for `[]`, has a loop that copies 64 bytes in each turn. No call. An array of elements with an alignment of less than 8 bytes, such as `[8]u8` or an array of a struct of two `u32`, can be at an address that is not a multiple of 8, so then its accesses are not aligned, which Normal memory permits, as for a field of a [`#[packed]` struct](/docs/structs/#packed-structs). Device memory takes an alignment fault for such an access, and with the MMU off, each data access is to Device memory. |
| `store` of `{}` at a struct of more than 4096 bytes | The code of `[]` of an array, but no access has more bytes than the alignment of the struct, so a `#[packed]` struct has one `strb` of `wzr` for each byte. A struct with an alignment of 8 has `stp` for each 16 bytes. An address that the compiler computes has the alignment of its value. |
| `xfer load(p)` of an `Option` of a linear type | The load of one word and the `str` of `xzr` over it. The proof that a `store` needs makes no code. |
| `widen`, `bitcast` | No code. |
| `truncate` | One `ubfx`. No code when the value has no set bit above the new width: `truncate` of `x >> 32` to a `u32` is only the `lsr`. No code for the value of a store, which writes only the low bytes of its register. |
| `x * 1`, `1 * x`, `x / 1` | No code. The value is `x`, in its register. |
| `x * 2^k` | One `lsl`, and one `ubfx` for a type below 64 bits, when the result can have a set bit above the type. |
| `x / 2^k` | One `lsr`. |
| `a << k`, `a >> k` | One `lsl` or `lsr` for a constant `k`, or one `lslv` or `lsrv` for another `k`. `<<` adds one `ubfx` for a type below 64 bits, when the result can have a set bit above the type. |
| `x % 2^k`, for `k` above 0 | One `and`. |
| `x / c`, `x % c` for another constant `c` that is not 0 | A product in place of the division: the code of a constant multiplier, one `umulh`, and one `lsr` for most `c`. An even `c` can add one `lsr` before the `umulh`. `%` adds the code of the constant `c` and one `msub`. When no multiplier of 64 bits gives the quotient for each value of `x`, the code is the constant `c` and `udiv`: `x / 7` of a `u64` is `udiv`, and `x / 7` of a `u32` load is one `umulh`. |
| `x / y`, `x % y` for a `y` that is not a constant | `udiv`, and `msub` for `%`, with no test of `y`: a `y` of 0 gives 0 for `/` and `x` for `%`. |
| `-x` | One `sub` from `xzr`, and one `ubfx` for a type below 64 bits. |
| `~x` | One `mvn`, and one `ubfx` for a type below 64 bits. |
| `a == b` as a value | `cmp` and `cset`. |
| An `if` or `for` condition | One branch: `tbz` or `tbnz` for a one-bit field, `cmp` and `b.cond` for a comparison, and `cbz` or `cbnz` for another value. `x == 0` and `x != 0` are `cbz` or `cbnz` on `x`, and `tbz` or `tbnz` when `x` is `y & c` with one bit in the constant `c`. `!` adds no instruction. |
| An `if` or `match` value | The code of the statement, and each block puts its value in one register: the home of the local, x0 for `return`, or a scratch register. A value in two or more registers, an `Option`, a `Result`, an enum with values, or a slice, is in x0 and the registers after it, as a result is. A `match` value without `_` has a `brk #0` for a value that no variant has. A `match` whose one body runs for each value computes the value, and then has the body with no compare and no branch. |
| A loop with a condition | The test is after the body, so each pass has one branch. |
| `break`, `continue` | One `b`. `if c { break }` and `if c { continue }` are one branch on `c`, as a condition is. A `continue` at the end of a loop body adds no code. |
| A range loop | Its variable and its end are in homes. The test is `cmp` and `b.lo`. A constant end that fits in the `cmp`, such as `0 ..< 512`, has no home. |
| A string loop | Its cursor and its end are in homes. One `ldr` reads the length before the loop, and each pass reads its byte with one `ldrb`. The test is `cmp` and `b.lo`. |
| A loop over elements | A range loop over an index with no name, from 0 to the length of the slice or the count of the array. The address, the index, and the end of a slice are in homes, and the count of an array is a constant end, as for a range loop. Each pass starts with the load of the element: one load at the address and the index, which the load shifts for an element of 2, 4, or 8 bytes. An address of an array that the code computes only from constants, constant tables, layout symbols, parameters, and `const` locals, with no division or remainder, which takes many cycles, has no home: each pass computes it, as for `load(@a[i])`. Each other address of an array goes to a home one time, before the first pass. |
| `const x = f() else { trap() }` | The call, then `cbnz x0`. `else { break }` and `else { continue }` are one `cbz x0` to the target of the jump. |
| `trap()` | `brk #0`, and in a function with [masks](#masks) also the `sb` after it. |
| A string, a function address, or a section symbol | `adrp` and `add`. A `string` value is the address of the `u64` length of the string, which its bytes follow, so it is one register. `len(s)` is one `ldr` from the value of `s`, and `@s[i]` adds `i + 8` to it. A slice of a string takes two registers: `@s[x ..< y]` is the value of `s` plus `x + 8`, and `y - x`. Each section of constants keeps one copy of equal string literals. `len` of a literal is a constant, with no `ldr`, and `@"text"[x ..]` is the address of the literal plus 8, then plus `x`, and the constant 4 less `x`. |
| A module variable | `adrp` and one load or store. A variable of an `Option` other than an `Option` of an address is two words, the tag and the value: a read loads the tag where the code tests it and the value where the code reads it, `.Some(v)` stores the value and then 1 in the tag, and `.None` stores 0 in each. |
| `v += x`, `v -= x` | `adrp` and one load, `add` or `sub` (and a `ubfx` for a type below 64 bits, when the result can have a set bit above the type), then `adrp` and one store. |

A constant operand goes in the instruction when it fits, such as a value
below 4096 for `add`, `sub`, and `cmp`. A `tbz` or a `tbnz` reaches only 32
KiB, so a condition on a one-bit field, or on one bit of a value, is an
error when its `if` body or loop body is longer than 32 KiB.

## Constants in registers

After the instructions that build a constant, their register holds a
copy of the constant. In straight code, the next use of the constant
takes the copy and builds nothing. A copy ends at an instruction that can
write its register, at a label, at a call, and at an `asm` block. A
constant of one instruction whose value must be in a given register, as
an argument in `x0`, is built there, because a `mov` from the copy saves
no instruction.

A constant that the code builds in a loop can have a home in a register,
as a local has. The constants take the registers with the other homes,
by the instructions that each home saves. A constant gets no stack slot.
The code builds the constant one time, before the outermost loop that
uses it, and each pass reads the home:

```wyst
const prime: u64 = 0x0100_0000_01b3

fn mix(seed: u64, count: u64) -> u64 {
  var value = seed

  for i in 0 ..< count {
    value = (value ^ i) * prime
  }

  return value / 1000
}
```

```text
40080020: aa0003ec  mov   x12, x0
40080024: d280366d  mov   x13, #0x1b3
40080028: f2c0200d  movk  x13, #0x100, lsl #32
4008002c: d280000b  mov   x11, #0x0
40080030: aa0103ee  mov   x14, x1
40080034: 14000004  b     0x40080044
40080038: ca0b0189  eor   x9, x12, x11
4008003c: 9b0d7d2c  mul   x12, x9, x13
40080040: 9100056b  add   x11, x11, #0x1
40080044: eb0e017f  cmp   x11, x14
40080048: 54ffff83  b.lo  0x40080038
4008004c: d343fd80  lsr   x0, x12, #3
40080050: d29ef9ea  mov   x10, #0xf7cf
40080054: f2bc6a6a  movk  x10, #0xe353, lsl #16
40080058: f2d374aa  movk  x10, #0x9ba5, lsl #32
4008005c: f2e4188a  movk  x10, #0x20c4, lsl #48
40080060: 9bca7c00  umulh x0, x0, x10
40080064: d344fc00  lsr   x0, x0, #4
40080068: d65f03c0  ret
4008006c: d50330ff  sb
```

`prime` is in `x13`, so a pass of the loop has no `mov` and no `movk`.
`mix` has no `bl`, so each home is a scratch register. `value / 1000` is
one `lsr` by 3, one `umulh` with the constant in `x10`, and one `lsr` by
4.

## Addresses of loads and stores

The address of a `load` or a `store` is a sum: of an address, the offset
of a field, and the index of an element times the element size. The load
or the store takes a part of the sum, so the compiler adds few `add`
instructions of its own:

- The constants of the sum are the offset of the instruction, when the
  offset is a multiple of the size below 4096 times the size. Thus the
  field of an address in a local is one load or store with no `add`.
- Two values with no constant are the base and the index of the
  instruction. An index of elements of the size of the load or the store
  has the shift of the instruction.
- Two values and a constant are one `add` and the offset. In straight
  code, the next load or store with the same two locals uses that `add`
  again. A label, a branch, a call, an `asm` block, and a write of one of
  the locals end the straight code.
- Another offset, such as that of a `u16` field of a `#[packed]` struct
  at an odd offset, keeps its `add`, and the offset is 0.

Each `load` and `store` of a value is one load or store of its size, in
the order of the source, so the compiler joins no stores.

```wyst
struct Record {
  head: [11]u64
  asked: u64
  question: [38]u8
}

fn ask(record: @var Record, count: u64) {
  if count > 32 {
    return
  }

  store(@record.question[count + 1], 0)
  store(@record.question[count + 2], 0)
  store(@record.asked, count + 3)
}

fn element(table: @[8]u64, i: u64) -> u64 {
  if i < 8 {
    return load(@table[i])
  }
  return 0
}
```

`ask` has no `bl`, so `record` stays in `x0` and `count` in `x1`. The
stores of `ask` are:

```text
add   x9, x0, x1
strb  wzr, [x9, #0x61]
strb  wzr, [x9, #0x62]
add   x10, x1, #0x3
str   x10, [x0, #0x58]
```

The field `question` is at offset 96, so the first store has the offset
97. The second store uses the `add` of the first. `table` stays in `x0`
and `i` in `x1`, so the load of `element` is `ldr x0, [x0, x1, lsl #3]`.

## Masks

A CPU predicts a branch and runs code before it knows the condition. On a
path that it predicted wrong, the test before a value does not hold. So an
index can be any number, and the value of a `.Some` can be what an earlier
use left in its register. A load there can read each byte of the address
space and leave a trace in a cache, which other code can measure. This is
variant 1 of Spectre.

In a program with a [vector table](/docs/boot-and-exceptions/), the code at
EL0 selects values that come to the code at EL1. Thus each function outside
`.el0` has these:

- **A mask at each index:** of an array, a slice, a `string`, an array of
  devices, and a bank of registers, and at the start and the length of a
  slice. The mask gives the index when its test holds, and else 0, or with an
  `and` the index modulo the length.
- **A mask at the value of a variant:** `v` of `.V(v)` of an enum with values,
  and of `.Ok(v)` and `.Err(v)`. It gives 0 when the tag is another one. Two
  names of one value are two locals for the checker, so a test of one proves
  no index for the other.
- **0 in the value of a `.None`:** a function that gives `.None` writes 0 in
  each register of the value. So the test of an `Option` needs no mask. A `?`
  that returns the `.None` of a call writes these zeros too. A `.None` that no
  code reads, as in a `match` with only `_`, needs none.
- **A mask at the offset of a loop** that copies or clears a large array.
- **An `sb` after each `brk`:** `sb` is the speculation barrier, and it ends
  the path, as after [a `ret`](#the-word-after-ret-and-eret).

The [proof](/docs/index-proofs/) stays necessary, so only a path that the CPU
predicted wrong gives another value.

| Test | Mask |
| --- | --- |
| `i < n`, with a constant power of two `n` | One `and` with `n - 1`. |
| `i < n` | `cmp i, n`, and `csel`, which gives `i` or 0. |
| The slice has `n` elements, for an address of a constant number of elements | `cmp` of the length and `n`, and `csel`, which gives the address or 0. |
| The tag is that of the variant | `cmp` of the tag and its number, and `csel`, which gives the value or 0. |
| The word before already holds the index below a constant `n`: an `and`, a shift, or a load of 1, 2, or 4 bytes | No code. |
| A second access with the same index, while its register does not change | No code. |

```wyst
#[vector_table]
const vectors = {
  current_sp0_sync = stop
  current_sp0_irq = stop
  current_sp0_fiq = stop
  current_sp0_serror = stop
  current_spx_sync = stop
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

pub fn word(words: @[16]u64, i: u64) -> u64 {
  return if i < 16 { load(@words[i]) } else { 0 }
}

pub fn byte(bytes: @[]u8, i: u64) -> u8 {
  return if i < len(bytes) { load(@bytes[i]) } else { 0 }
}

pub fn slot(words: @[16]u64, i: u64) -> u64 {
  return load(@words[i & 15])
}

pub enum Source: u8 {
  Number(u64) = 0
  Word(@u64) = 1
}

pub fn read(source: Source) -> Option<u64> {
  return match source {
    .Number(_) { .None }
    .Word(p) { .Some(load(p)) }
  }
}

fn stop() -> never {
  trap()
}
```

The loads of the first three functions, and the code of `read`, are:

```text
word:  and   x9, x1, #0xf
       ldr   x0, [x0, x9, lsl #3]

byte:  cmp   x2, x1
       csel  x9, x2, xzr, lo
       ldrb  w0, [x0, x9]

slot:  and   x9, x1, #0xf
       ldr   x0, [x0, x9, lsl #3]

read:
400800f0: b40000a0  cbz   x0, 0x40080104
400800f4: f100041f  cmp   x0, #0x1
400800f8: 540000c0  b.eq  0x40080110
400800fc: d4200000  brk   #0
40080100: d50330ff  sb
40080104: d2800000  mov   x0, #0x0
40080108: d2800001  mov   x1, #0x0
4008010c: 14000005  b     0x40080120
40080110: f100041f  cmp   x0, #0x1
40080114: 9a9f002b  csel  x11, x1, xzr, eq
40080118: f9400161  ldr   x1, [x11]
4008011c: d2800020  mov   x0, #0x1
40080120: d65f03c0  ret
40080124: d50330ff  sb
```

The `and` of `slot` is the one of its source, `i & 15`. In `read`, the `.None`
puts 0 in `x1` also, and the load takes the address only when the tag is 1.

- The code has no `csdb`. The architecture lets a CPU predict the result of
  a `csel` or the value of a load, and only a `csdb` after the mask stops
  that. A measurement on the M1 Ultra found no such prediction. That is no
  promise of the architecture.
- On a wrong path, the CPU can still run past another test, such as the test
  of a right. The source can put such a test in the address: `p & (0 - bit)` is
  0 when `bit` is 0, and `p` when `bit` is 1. The value of an `Option` that an
  `asm` block gives, and a value that `load` takes from memory that holds
  another type, have no mask.
- The program must map no data at address 0 that the code at EL0 can choose,
  because a mask gives that address.
- The masks do not stop a load that gives the value from before an older store
  to the same place, which is variant 4 of Spectre.
- The compiler reads the words of each mask and of each `brk` again after it
  makes a function. The build stops when one of them is missing.

`wync build --indexes masks.txt` writes one line for each value with a mask:
its place, what it is, its function, and the address and the words of its mask.
`held` is a word before the mask that holds the index, `same` is the index of
an earlier mask, and `sum` is a sum with one:

```text
masks.wyst:22:34 index masks.word 0x400800a4 and
masks.wyst:26:42 index masks.byte 0x400800c4 cmp csel
masks.wyst:30:24 index masks.slot 0x400800e0 held
masks.wyst:40:18 none masks.read 0x40080104 mov
masks.wyst:41:11 value masks.read 0x40080110 cmp csel
```

## The word after `ret` and `eret`

The compiler writes `sb`, the speculation barrier, after each `ret` and after
each `eret` line. The two always leave, so no path of the program gets to the
`sb`. But a CPU also starts instructions before it knows that they run, and
drops their results when they do not. The architecture lets it start the word
after a `ret` or an `eret` in this way. Without the `sb`, that word is the
code of another path or of another function. It starts with the registers of
the function that returns, or with those that the block loaded for the lower
exception level. A load of it can use one of them as an address and leave a
trace in a cache. For example, `enter` goes to EL0:

```wyst
#[naked]
pub fn enter() -> never {
  asm(entry in x0 = 0x4010_0000, state in x1 = 0) -> never {
    msr elr_el1, x0
    msr spsr_el1, x1
    movz x0, #0
    movz x1, #0
    eret
  }
}
```

```text
enter:  mov   x9, #0x40100000
        mov   x10, #0x0
        mov   x0, x9
        mov   x1, x10
        msr   ELR_EL1, x0
        msr   SPSR_EL1, x1
        mov   x0, #0x0
        mov   x1, #0x0
        eret
        sb
```

`sb` ends such a path on each core with `FEAT_SB`, such as the Apple cores: no
instruction after it runs until the CPU knows that the `sb` itself runs, which
is never so here. On a core with no `FEAT_SB`, such as the Cortex-A76, the
word is an undefined instruction, which also never runs.

A `brk` does not end the path on each core: the architecture forbids a CPU to
go on after it only from Armv9.4. In a measurement on the M1 Ultra, a load
after a `brk` on a wrong path ran and left its line in the cache in each of
4000 passes, on an E core and on a P core. After an `sb`, it ran in none. A
load directly after a `ret` also ran in none. So the `sb` there is for what the
architecture permits, and not for a known defect of this CPU.

No code has a `br` or a `blr`, the other branches to an address in a register:
the compiler writes none, and no line of an `asm` block can be one.

The compiler writes no such word after these ends of a path:

- **`b` and `bl`:** a loop with no end ends in `b`, and a call of a function
  that returns `never` is a `b` or a `bl`. Arm asks for no word after a branch
  to a fixed address.
- **`trap()`** in a function with no [masks](#masks), which is only `brk`: a
  wrong path can go on after it, with the values of the test that failed. In a
  function with masks, `trap()` has its `sb`.
- **`svc`, `hvc`, and `smc`, or a wait such as `wfi`, at the end of an `asm`
  block:** the code of the next statement comes after it, also when the
  handler does not return, such as the `b` of `for {}`. A function that
  returns `never` and has no such statement is an error.

## Linking

The linker puts each function in its section, in this order: the entry,
then each function of the vector table of EL1 and then of that of EL2, in
entry order, then the function
of each [function symbol](/docs/layout-files/#function-symbols) of the
layout in file order, then the other functions breadth first. Each
function adds its new callees and the new functions that it takes with
`@` to the end of the order, in the order of their first use. Each
function starts at the end of the one before it, or with
[`functions align`](/docs/layout-files/#function-alignment) at the next
multiple of that alignment, with words of 0 between the two. A function
that the entry, the vector tables, and the function symbols of the layout
do not reach gets no code. [`.rodata_el0`](/docs/layout-files/#constants-of-el0)
holds only the strings and the constant tables whose address the code of
`.el0` takes, and `.rodata` only those of the other reached functions,
each with each string that such a table holds. The strings come first, and
then the tables, each in the order that the checker reads them. A table
that the code of the reached functions does not use has no ELF symbol.
The linker then writes the branch offsets and the addresses. The ELF
file has no relocations. See [ELF output](/docs/elf-output/).
