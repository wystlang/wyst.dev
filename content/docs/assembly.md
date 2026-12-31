---
title: Assembly
summary: Checked asm blocks, their inputs, address inputs, outputs, and registers, Option outputs, blocks that do not return, and SIMD lines.
---

An `asm` block writes A64 instructions directly. The compiler checks each
line against tables from the Arm specification, gives the block typed
inputs and outputs, and keeps each line in order.

## asm blocks

`asm(inputs) { lines }` is a statement. After the compiler expands
[repeated lines](#repeated-lines), each line is one A64 instruction in
the canonical Arm form of its encoding. A block without inputs can leave
out the parentheses:

```wyst
fn sync() {
  asm {
    dsb ish
    isb
  }
}
```

An Arm alias, such as `mov`, `cmp`, or `lsl`, is an error. Write the
instruction that the alias names:

- `orr to.x, xzr, from.x` for `mov to.x, from.x`
- `subs xzr, from.x, #1` for `cmp from.x, #1`
- `ands xzr, a.x, b.x` for `tst a.x, b.x`
- `ubfm to.x, from.x, #61, #60` for `lsl to.x, from.x, #3`
- `madd to.x, a.x, b.x, xzr` for `mul to.x, a.x, b.x`
- `csinc to.x, xzr, xzr, cs` for `cset to.x, cc`
- `ins v1.h[0], from.w` for `mov v1.h[0], from.w`
- `add sp, x0, #0` for `mov sp, x0`

The conditions `hs` and `lo` are `cs` and `cc`.

A barrier option is a number or its Arm name: `dsb sy` is `dsb #15`. A DC,
IC, or TLBI operation of the A64 tables can use its Arm name, such as
`tlbi vmalle1`. The tables have no other system operation, so a line such
as `at s1e1r` is an error. A line names a register exactly when the
operation reads one: `dc zva` with no register is an error, because it
would write zeros at address 0. `tlbi vae1is, xzr` gives the value 0. An
operation of EL2, such as `tlbi alle1`, is an error at EL1.

The compiler checks each line for the kernel at EL1, at EL2 in an
[`#[el2]` function](/docs/boot-and-exceptions/#el2-functions), or at EL0
in a function in the section `.el0`, on the QEMU `virt` target: the
base A64 instructions, the SIMD registers (`FEAT_FP` and `FEAT_AdvSIMD`),
the lines of AES, of the polynomial multiplication of 64-bit elements, and
of SHA-256 (`FEAT_AES`, `FEAT_PMULL`, and `FEAT_SHA256`), the lines of
CRC-32 (`FEAT_CRC32`), the atomic instructions (`FEAT_LSE`) and the VHE
registers (`FEAT_VHE`) of the Cortex-A76, the GICv3 CPU interface
(`FEAT_GICv3`), and the PMUv3 (`FEAT_PMUv3`). It also takes the line `pacga`
and the key registers of pointer authentication (`FEAT_PAuth`), and the bit
PSTATE.DIT (`FEAT_DIT`), of the Apple cores. An instruction, a system
register, or a PSTATE field that needs a higher exception level or another
feature is an error. An inline function has the section of its module, as a line
`functions m in s` of the layout gives, so the compiler checks it at EL0
when the line puts its module in `.el0`, as
[Function sections](/docs/layout-files/#function-sections) gives. A
function in `.el0` can read `cntvct_el0`, but not `ttbr0_el1`:

```wyst fails
#[section(.el0)]
fn table() -> u64 {
  return asm -> value {
    mrs value.x, ttbr0_el1
  }
}
```

```text
main.wyst:4:5: error: system register `TTBR0_EL1` requires EL1 or higher
```

The lines of CRC-32 are `crc32b`, which adds one byte to a CRC-32, and
`crc32x`, which adds 8 bytes. The CRC-32 and the result have 32 bits, so
a line names them with the view `w`, and the 8 bytes of `crc32x` with `x`:

```wyst
fn crc(sum: u64, bytes: u64) -> u64 {
  return asm(sum, bytes) -> value {
    crc32x value.w, sum.w, bytes.x
  }
}
```

`pacga` is the only line of pointer authentication. It gives a code of a
value and a modifier, with the key of the system registers `APGAKeyLo_EL1`
and `APGAKeyHi_EL1`, in the high 32 bits of its result, and 0 in the low 32
bits. Its registers have 64 bits. In a line with physical registers, the last
one can be `sp`, but not `xzr`. The Cortex-A76 does not have the feature, and
the compiler does not see on which CPU the code runs, so only code for an
Apple core can use the line:

```wyst
fn sign(data: u64, modifier: u64) -> u64 {
  return asm(data, modifier) -> tag {
    pacga tag, data, modifier
  }
}
```

`msr dit, #1` sets PSTATE.DIT, and `msr dit, #0` clears it. The CPU takes bit 0
of the number. `mrs value.x, dit` and `msr dit, value.x` read and write the bit
as bit 24 of a register. Code at each exception level, also in `.el0`, can
have these lines. While the bit is 1, the time of many instructions, which the
Arm manual lists, does not depend on their data. The Cortex-A76 does not have
the feature, so only code for an Apple core can use the lines:

```wyst
fn constant_time() -> u64 {
  return asm -> before {
    mrs before.x, dit
    msr dit, #1
  }
}
```

[SIMD lines](#simd-lines) gives where a line can name a SIMD register.

## Inputs

An input is `name = value`, or `name` alone, which is `name = name`. The
value has a value type, or it is an address of memory, as
[Address inputs](#address-inputs) gives. An untyped integer is a `u64`. A
slice, a `string`, an `Option`, and the address of a register map are not
inputs. A block has at most 9 inputs. An input takes its type from its
value, so `name: T in xN` is an error.

[`bitcast`](/docs/addresses/#bitcast) of an `@var` address of memory, or
of an `@var` slice, gives the address as a `u64`, so it is an input. A
line that uses that `u64` as an address asserts that each access stays
in the memory of the address, which the compiler does not check. An integer has no access, so `bitcast` gives no `u64` of a
read-only address, such as the address of a constant table or of a byte
of a string:

```wyst
struct Message {
  count: u64
  bytes: [256]u8
}

fn clean(block: @var Message) {
  asm(start = bitcast(@block.bytes)) {
    dc civac, start
  }
}
```

```wyst fails
const steps: [2]u16 = [0, 0x1018]

fn clear() {
  asm(cell = bitcast(@steps[0])) {
    strh wzr, [cell]
  }
}
```

```text
main.wyst:4:22: error: `bitcast` gives a `u64` only of an `@var` address or slice, because `bitcast` of an integer gives an `@var`, and this is @u16
```

Where an instruction takes a general register, a line names an input
that is not an address: `name`, or `name.x` and `name.w` for the 64-bit
and the 32-bit view. A line can also name `xzr` or `wzr`. When a 32-bit
form and a 64-bit form both accept a line, the line must give the view:

```wyst
fn save(address: @var u64, value: u64) {
  asm(address, value) {
    str value.x, [address]
  }
}
```

A line cannot name a physical general register, such as `x3`, or `sp`. The
compiler chooses the registers, except as
[Physical registers](#physical-registers) gives.

An input, the output, or a `scratch` operand with the form of a register
name, such as `x0`, `d0`, or `x32`, is an error, because a line does not
read such a name as an operand:

```wyst fails
fn save(address: u64, value: u64) {
  asm(address, x1 = value) {
    str x1, [address]
  }
}
```

```text
main.wyst:2:16: error: `asm` operand `x1` has the form of a register name
```

## Address inputs

An input can be an address of memory `@T`: `name = a`, as in
`asm(simd = @before.simd)`, or `name` alone for a local, a parameter, or
a module variable of type `@T`, also with `in xN`. Its register holds the
address for the block, and the compiler proves each access through it.

A memory operand of a line names the input with a path of fields and an
optional immediate `#N`, `#-N`, or `#0xN`: `[work]`, `[work.state]`, and
`[work.state, #16]`. The compiler adds the offset of the path to the
immediate, and the sum must fit the field of the encoding, as an
immediate must. Thus a form with no immediate, such as `swp` or `ldar`,
takes only a path at offset 0, such as `[lock]` of
`asm(lock = @state.lock)`. The input has no `.x` or `.w` view, so `.f`
after it always names a field:

```wyst
struct Work {
  count: u64
  state: [4]u64
}

fn second(work: @Work) -> u64 {
  return asm(work) -> value {
    ldr value.x, [work.state, #8]
  }
}
```

The line is `ldr value.x, [work, #16]`, because `state` is at offset 8.
The A64 tables give the bytes of each access, also of a pair, such as
`ldp`, and of a list of SIMD registers. The compiler proves that each
byte of the access is in the field that the path names, or in `T` when
the path names no field:

```wyst fails
struct Work {
  count: u64
  state: [4]u64
}

fn after(work: @Work) -> u64 {
  return asm(work) -> value {
    ldr value.x, [work.state, #32]
  }
}
```

```text
main.wyst:8:5: error: the `asm` line accesses 8 bytes at offset 32 of `work.state`, which has 32 bytes
```

An exclusive, atomic, load-acquire, or store-release line, such as
`ldxr`, `swp`, `ldar`, or `stlr`, takes an alignment fault at an address
that is not a multiple of its bytes. The target of an address input has
the alignment of `T`, so for such a line the compiler proves that the
alignment of `T` is at least the bytes of the access, and that the offset
of the access is a multiple of them:

```wyst fails
fn take(word: @[2]u32) -> u64 {
  return asm(word) -> old {
    ldar old.x, [word]
  }
}
```

```text
main.wyst:3:5: error: the `asm` line is an exclusive, atomic, load-acquire, or store-release access of 8 bytes, so its address must be a multiple of 8: it is at offset 0 of the target of `word`, which has the alignment 4
```

The address of a field of a
[`#[packed]` struct](/docs/structs/#packed-structs) and a
[view](/docs/addresses/#views) have the type of an aligned address, so
for these inputs the alignment is an assertion, which the compiler does
not check. Thus the view `@[2]u64` of a field `bytes: [16]u8` at offset 1
is an address input that `ldxr` accepts, and `ldxr` takes an alignment
fault there.

A post-index form, such as `ld1 { v0.4s }, [keys], #16`, accesses the
memory at the register, and then adds its step to the register. The
compiler checks each later access at the new offset. A block has no
branch, so each offset is a number, and the proof is exact. The memory
operand of a post-index form names no field at an offset, such as
`[keys.round]` when `round` is not at offset 0, because the access is at
the register. A pre-index form, such as `ldr value.x, [keys, #16]!`, is
an error.

Each other use of the register is an error: a line that writes it, a
copy, a register offset form, such as `ldr value.x, [keys, index.x]`, and
a store of its value. The handler of an exception can read each
register, so a block with an address input has no exception line, such
as `svc`. An `Option<u64>` output gives the values of `x0` and `x1`, so an
address input is not in `x0` or `x1` of a block with such an output:
without `in`, it keeps `x(9 + i)`, also when its local has a home in `x0`
or `x1`. Thus the address does not go out of the block:

```wyst fails
fn copy(record: @[2]u64) -> u64 {
  return asm(record) -> address {
    orr address.x, xzr, record.x
  }
}
```

```text
main.wyst:3:5: error: input `record` is an address, so a line names it only as the base of the memory operand of a load or a store
```

An input takes a [lent address](/docs/addresses/#lent-addresses), such as
the address of a local array, because it does not go out of the block:

```wyst
fn pair(first: u64, second: u64) -> u64 {
  var words: [2]u64
  asm(words = @words, first, second) {
    stp first.x, second.x, [words]
  }

  return load(@words[0]) ^ load(@words[1])
}
```

A block with an exception line takes an address as the `u64` of
`bitcast`, as [Inputs](#inputs) gives:

```wyst fails
const call_send: u64 = 11

fn send(message: @[8]u64) {
  asm(message in x0) {
    svc #call_send
  }
}
```

```text
main.wyst:5:5: error: the handler of the exception of this `asm` line can read the register of address input `message`; `bitcast` gives the `u64` of an `@var` address
```

A line that stores through the input needs an `@var` input, as
[`store`](/docs/addresses/#load-and-store) does, and a line that only
loads takes each input. Thus a store through the address of a constant
table or of a byte of a string, which are
[read-only](/docs/addresses/#read-only-addresses), is an error, and a
load through it is correct. This function loads 32 bytes of a table:

```wyst
const keys: [8]u32 = [1, 2, 3, 4, 5, 6, 7, 8]

#[section(.el0)]
fn load_keys() {
  asm(table = @keys) {
    ld1 { v0.4s }, [table], #16
    ld1 { v1.4s }, [table], #16
  }
}
```

```wyst fails
const steps: [2]u16 = [0, 0x1018]

fn clear() {
  asm(cell = @steps) {
    strh wzr, [cell]
  }
}
```

```text
main.wyst:5:5: error: the `asm` line stores through input `cell`, which is @[2]u16, but a store needs an `@var` address
```

A `load` of an address from memory asserts the address, as
[Addresses in memory](/docs/addresses/#addresses-in-memory) gives. Thus a
line that stores through the input, also with an atomic operation, into a
place that holds an address or an `Option` of an address, in a field or
an element at each depth, is an error, as such a
[view](/docs/addresses/#views) is, and no line writes an integer over an
address. A load from such a place is correct. The place is the field
that the path names, or `T` when the path names no field, so
`str xzr, [link.count]` is correct, and `str xzr, [link]` is an error:

```wyst fails
struct Link {
  count: u64
  record: @u64
}

fn clear(link: @Link) {
  asm(link) {
    str xzr, [link]
  }
}
```

```text
main.wyst:8:5: error: the `asm` line cannot store into `link`, which holds an address or an `Option` of one: the line could write other bytes over the address
```

The lines of a naked function and of a block that does not return name
physical registers, and a line can write the register of an input, so
these blocks have no address input. They take the `u64` of an address
from `bitcast`, as above, and the compiler does not check those accesses.

## Inputs in fixed registers

`name in xN = value`, with N from 0 to 7, puts the input in `xN`. Two
inputs cannot name one register. Thus a block can give the arguments of a
call to firmware, such as the PSCI call `CPU_ON`:

```wyst
const cpu_on: u64 = 0xc400_0003

fn start_cpu(target: u64, entry: u64) {
  asm(function_id in x0 = cpu_on, cpu in x1 = target, address in x2 = entry, context in x3 = 0) {
    hvc #0
  }
}
```

An `hvc` or an `svc` can change `x0` to `x17`, as a call can. The compiler
keeps no value in these registers while the block runs, so this is safe:
each home that holds a value at the block is in `x19` to `x28` or in a
stack slot, as [Registers](/docs/code-generation/#registers) gives.

## Immediates

Where an instruction takes an immediate, `#name` or `#m.name` gives the
value of a `uN` or enum constant. `#E.V` or `#m.E.V` gives the value
of variant `V` of enum `E`. A line gives `.V` no type, so the line names
the enum:

```wyst
const wait: u64 = 4

enum Call: u16 {
  Send = 11
}

fn calls() {
  asm {
    svc #wait
    svc #Call.Send
  }
}
```

The value must fit the field, as a literal must. A local is not a constant.

## Repeated lines

Use `for i in a ..< b` inside an `asm` block to repeat instructions
without a branch. Both bounds must be constants of type `u64`. The
compiler gives `i` each value from `a` up to but excluding `b`, in order.
If `a >= b`, the group gives no lines. Thus a constant of the target, 0 or 1,
as the end of a group gives lines that only one target has. An `if` around
the block differs: the compiler keeps each branch of the source, also one on
a constant, and its test changes a register.

For example, this function loads the first word and then adds the words
at byte offsets 8, 16 and 24.

```wyst
fn sum(m: @[4]u64) -> u64 {
  return asm(m, scratch part) -> total {
    ldr total.x, [m]
    for i in 1 ..< 4 {
      ldr part.x, [m, #8 * i]
      add total.x, total.x, part.x
    }
  }
}
```

The index is a constant. You can use it in an immediate, an offset or a
register number such as `v[i].16b` or `x[i]`. You cannot write it. Its
name cannot be a builtin name, a register name, an operand name or the
index of an enclosing group. An expression with the index is a constant
`u64`, so a negative value, as in `#-8 * i`, is not implemented now. Each
copy must fit the instruction and obey the register and memory rules.
The compiler adds no instructions between copies, so you can pass the
carry flag from one copy to the next. Groups can nest. The sum of
iterations and repeated instructions is at most 65,536 in a block, and at
most 262,144 in all the blocks of a build. A nested group with no
iterations counts as one, and a block of an inline function counts one
time. The limit of the copies of
[Inline functions](/docs/functions/#inline-functions) counts its lines in
each copy. The error is at the group or the line that passes the limit.

## What a line cannot do

A line cannot write an input, except with the post-index form of an
[address input](#address-inputs). A line cannot branch or refer to a
label. Thus control
leaves the block only after its last line, or by an exception, as with
`brk`, `svc`, or `hvc`.

```wyst fails
fn bump(count: u64) {
  asm(count) {
    add count.x, count.x, #1
  }
}
```

```text
main.wyst:3:5: error: the `asm` line writes input `count`
```

A line of the Arm branch class, such as `b`, `br`, or `ret`, is an error.
So is `eret`, except at the end of a block that does not return.

## Scratch registers

`scratch name` after the inputs gives the block a register of its own.
It holds no value when the block starts. A line can read it and write it,
and a block that does not write it is an error. Thus a block can copy 16
bytes with `ldp` and `stp`:

```wyst
fn copy(to: @var [2]u64, from: @[2]u64) {
  asm(to, from, scratch low, scratch high) {
    ldp low, high, [from]
    stp low, high, [to]
  }
}
```

A line that reads a `scratch` operand before a line writes it is an error,
because its register can be one of `x0` to `x8`, which can hold a
parameter or the result of a call when the block starts. A line such as
`add t.x, t.x, #1` reads `t` before it writes it. After an exception
line, a line that reads a `scratch` operand in `x0` to `x17` is an error
until a line writes it again, as [Exception lines](#exception-lines)
gives.

Each input comes before each `scratch` operand. A naked function and a
block that does not return name physical registers, so they have no
`scratch` operand.

```wyst fails
fn store_zero(address: @var u64) {
  asm(address, scratch zero) {
    str xzr, [address]
  }
}
```

```text
main.wyst:2:24: error: no line of this `asm` block writes `scratch zero`
```

## Registers

A block has at most 28 registers for its inputs, a `u64` output, and its
`scratch` operands together: `x9` to `x17`, `x0` to `x8`, and `x19` to
`x28`. Code that needs more values than that keeps some of them in memory,
and gives one `scratch` operand to more than one of them.

Input `i` has the register `x(9 + i)`, or `xN` for `in xN`, and the
output has the register after the inputs, so a block has at most 9
inputs, or 8 with an output. The `scratch` operands take the registers after the output to
`x17`, then `x0` to `x8`, and then `x19` and the registers after it. A
`scratch` operand does not take the register of an `in xN` input, or `x0`
and `x1` of an `Option<u64>` output. An `in xN` input also takes its place
`x(9 + i)`. Thus a block has at most 28 registers, less one for each
`in xN` input and, with an `Option<u64>` output, less each of `x0` and
`x1` that no input holds. An `Option<u64>` output is in `x0` and `x1`,
which are not in this count. When this limit is less than 28, the error
for the first `scratch` operand after the limit says that no register is
free for it.

A call must keep `x19` to `x28`. The function of a block that uses them
saves them in its prologue, with the registers of its locals, and loads
them again in its epilogue, so the block needs no line to save them. This
block adds two numbers of 256 bits with 11 registers, so `m2` and `m3` are
in `x0` and `x1`:

```wyst
// z = x + y, for four limbs of 64 bits each, the low limb first.
fn add256(z: @var [4]u64, x: @[4]u64, y: @[4]u64) {
  asm(z, x, y, scratch a0, scratch a1, scratch a2, scratch a3, scratch m0, scratch m1, scratch m2, scratch m3) {
    ldp a0, a1, [x]
    ldp a2, a3, [x, #16]
    ldp m0, m1, [y]
    ldp m2, m3, [y, #16]
    adds a0, a0, m0
    adcs a1, a1, m1
    adcs a2, a2, m2
    adc a3, a3, m3
    stp a0, a1, [z]
    stp a2, a3, [z, #16]
  }
}
```

An input without `in` whose value is a local with a home in a register
is in that register, and the compiler makes no move. Two such inputs with
the same local are in one register. A line cannot write such an input,
and the home is not the register of a `scratch` operand or of an input
that a line writes: it is above the operands in the scratch registers,
in `x19` to `x28` after the registers of the blocks, or in the argument
register of a parameter that no line writes and that no move of the
block changes before the lines read it, as
[Registers](/docs/code-generation/#registers) gives. Thus the local keeps
its value. Only a `u64` output can take the home, when the value of the
block goes there, as [Outputs](#outputs) gives: the home of the local of
an assignment, or the argument register of a parameter, which has
another home when code reads it after the block. An input
keeps `x(9 + i)` when its value is not such a local, when it comes before
the last input with a call, when it is an address input of a block with
an `Option<u64>` output, as [Address inputs](#address-inputs) gives, or
when a post-index form moves it. The line of that form writes the
register, so the local keeps its value. In this loop, `to` is the local
`at` in `x11`, and `value` is the parameter in `x2`:

```wyst
// Writes `value` to each 8 bytes from `start` to `end`, 16 bytes at a
// time.
fn fill(start: u64, end: u64, value: u64) {
  var at = start
  for at < end {
    asm(to = at, value) {
      stp value.x, value.x, [to]
    }

    at += 16
  }
}
```

```text
4008002c: aa0003eb  mov   x11, x0
40080030: 14000003  b     0x4008003c
40080034: a9000962  stp   x2, x2, [x11]
40080038: 9100416b  add   x11, x11, #0x10
4008003c: eb01017f  cmp   x11, x1
40080040: 54ffffa3  b.lo  0x40080034
40080044: d65f03c0  ret
40080048: d50330ff  sb
```

Each pass of the loop is its `stp`, the `add` of `at`, and the test, with
no move.

## Outputs

`asm(inputs) -> out { lines }` is a value: the value of the output `out`
after the last line. As a call, it can be the value of a local `const`, of
a local `var`, of an assignment, or of `return`, an operand, or an
argument. A line can read and write the output. A block that does not
write its output is an error.

```wyst
fn try_lock(word: @var u64) -> u64 {
  return asm(word, one = 1) -> held {
    swpa one.x, held.x, [word]
  }
}

fn ticks_since(start: u64) -> u64 {
  return asm -> now { mrs now, cntvct_el0 } - start
}
```

`swpa` writes 1 to the lock word, and `held` gets the old word. The output
is a `u64`, because a register holds 64 bits. `bitcast` gives a
[`#[bits]` struct](/docs/enums-and-bit-structs/#values) with backing type
`u64` from the value. A block with a `u64` output has at most 8 inputs.
The inputs without `in` that are not in the homes of their locals are in
the scratch registers, and an `svc` or an `hvc` can change `x0` to `x17`.
Thus the compiler keeps each value that it needs after the block in a
home while the block runs, as for a call. The compiler gives the output
its register, and a line gives it its value. Thus an output in a named
register, `-> name in xN`, an output with a value, a `scratch` output, and
a list of outputs, `-> (a, b)`, are errors.

A `u64` output is in the register that its value goes to: the home of
the local of a `const`, a `var`, or an assignment, `x0` for `return`, or
the register of the argument for an argument that goes directly to its
register. The compiler makes no move after the block. A block has no
branch, so the order of its lines gives each rule exactly. The output
keeps the register after the inputs when that register holds an operand
that a line writes, as a `scratch` operand or an input that a post-index
form moves, or an operand that a line reads after the line that first
writes the output. An exception line reads each `in xN` input, because
the handler of its exception reads the arguments there. The line that
first writes the output can read an operand in that register, but not
when it is a load, a store, or an atomic line, because a status or a
target register that is also a base or a value is CONSTRAINED
UNPREDICTABLE for some of them, as `stxr`. Then the output moves after
the block. An `Option<u64>` output stays in `x0` and `x1`.

This function has no call, so `a` and `b` stay in `x0` and `x1`, where
the lines read them. `csel` first writes `r`, and no line after it reads
`a`, so `r` is in `x0`:

```wyst
fn least(a: u64, b: u64) -> u64 {
  return asm(a, b) -> r {
    subs xzr, a.x, b.x
    csel r.x, a.x, b.x, cc
  }
}
```

```text
40080020: eb01001f  cmp   x0, x1
40080024: 9a813000  csel  x0, x0, x1, lo
40080028: d65f03c0  ret
4008002c: d50330ff  sb
```

When the block starts, the code before the block, the code of an input,
or an input can leave a value in the register of the output, such as an
address that it computed. Thus a line that reads the output before a line
writes it is an error:

```wyst fails
fn next(count: u64) -> u64 {
  return asm(count) -> out {
    add out.x, out.x, count.x
  }
}
```

```text
main.wyst:3:5: error: the `asm` line reads output `out` before a line writes it
```

## Exception lines

A line of `svc`, `hvc`, `smc`, `brk`, `hlt`, or `udf` is an exception
line. It goes to the handler of an exception, which can change `x0` to
`x17`, and the block continues after the line when the handler returns.
Thus a line after an exception line cannot read a value that the handler
left in a register:

- An input can be in `x0` to `x17`, and a line cannot write an input
  that is not an address. A block with an address input has no exception
  line, as [Address inputs](#address-inputs) gives. Thus a line after an
  exception line that reads an input is an error.
- The output can be in `x0` to `x17`, so after an exception line, a line
  that reads it is an error until a line writes it again. The value of the
  block is a read of the output after its last line, so a line after the
  last exception line must write the output.
- After an exception line, a line that reads a `scratch` operand in `x0`
  to `x17` is an error until a line writes it again. A `scratch` operand
  from `x19` keeps its value.
- After an exception line, only the handler of an `svc` gives an
  `Option<u64>` output its value in `x0` and `x1`, so the last exception
  line of a block with such an output must be `svc`, as
  [Option outputs](#option-outputs) gives.

```wyst fails
const call_send: u64 = 11

fn send(message: u64) -> u64 {
  return asm(message) -> sent {
    svc #call_send
    orr sent.x, xzr, message.x
  }
}
```

```text
main.wyst:6:5: error: the `asm` line reads input `message`, which the handler of an exception of a line before it can change
```

## Option outputs

A block with the output type `Option<u64>` takes `x0` and `x1` after its
last line as the result of a call: `x0` is 0 for `.None` and not 0 for
`.Some`, and `x1` is the value of `.Some`. A kernel call from EL0 gives its
result in this form, so the code uses it as it uses the result of a
function:

```wyst
const call_receive: u64 = 4

fn receive() -> Option<u64> {
  return asm -> result: Option<u64> {
    svc #call_receive
  }
}
```

The `Option` of a block has the uses of the `Option` result of a call:
`else`, `?`, `match`, an argument, the value of a local `const`, and the
value of `return` in a function with an `Option<u64>` result. The block
has an `svc` line, or inputs in `x0` and `x1`. No line can name the output or `x0` and
`x1`. The value of `.Some` is a `u64`, because a register holds 64 bits,
so an output with a type is an `Option<u64>`, and `-> out: u32` is an
error. An output with no type is a `u64`, so `else` and `?` do not take
it:

```wyst fails
fn midr() -> u64 {
  const id = asm -> id {
    mrs id, midr_el1
  } else {
    trap()
  }
  return id
}
```

```text
main.wyst:2:21: error: `else` takes an `Option`, and an `asm` output with no type is a `u64`
```

The handler of an exception line other than `svc`, such as `hvc` or
`brk`, can change `x0` and `x1`. Thus when the block has an exception
line, its last exception line must be `svc`:

```wyst fails
fn query(function: u64, argument: u64) -> Option<u64> {
  return asm(function in x0, argument in x1) -> result: Option<u64> {
    hvc #0
  }
}
```

```text
main.wyst:2:49: error: the handler of an exception of a line of this `asm` block can change its output `result` in x0 and x1, so its last exception line must be `svc`
```

## Blocks that do not return

`asm(inputs) -> never { lines }` does not return. Its last line is `eret`,
and no other line can be `eret`. The block ends its own block, as a call to
a `never` function does. The kernel returns to EL0 with such a block:

```wyst
fn resume() -> never {
  asm -> never {
    eret
  }
}
```

The compiler writes one word after the `eret`, `sb`, which stops a CPU that
goes on there on a wrong path, as [Code
generation](/docs/code-generation/#the-word-after-ret-and-eret) gives. It is
the one word that the compiler adds to the lines of a block.

## Physical registers

The lines of a naked function and of a block with output `never` name
physical general registers and `sp`, and no input names. No code of the
compiler needs a register after these blocks. Each input of these blocks
needs `in xN`, these blocks have no address input, and they have no
output. A line can read a parameter of the function in its register and
store through it, so the function takes each address and slice parameter
as `@var`, also in an `Option` or a `Result`, and a `string` parameter,
also in an `Option` or a `Result`, is an error:

```wyst fails
fn halt(record: @u64) -> never {
  asm -> never {
    str xzr, [x0]
    eret
  }
}
```

```text
main.wyst:1:17: error: a function with an `asm` block that does not return takes each address and slice parameter as `@var`, because its lines can store through the register of a parameter, and parameter `record` is @u64
```

A naked function sets the stack with such a block, as
[Boot and exceptions](/docs/boot-and-exceptions/) shows.

An inline function is not naked, and it cannot have a block that does not
return. Its body is in the code of each caller, so a line could read a
parameter of that caller in its register and store through it, also
through a read-only address, as `first` here:

```wyst fails
fn wipe_first(first: @u64) -> never {
  wipe()
}

#[inline]
fn wipe() -> never {
  asm -> never {
    str xzr, [x0]
    eret
  }
}
```

```text
main.wyst:7:3: error: an inline function cannot have an `asm` block that does not return, because its lines name physical registers, and in the code of a caller they can read the parameters of that caller
```

## SIMD lines

A line that names a SIMD register, such as `v0.16b`, `d0`, or `q0`, is a
SIMD line. The language has no type for these registers, and the compiler
makes no SIMD line of its own. A line names a physical SIMD register, also
in a block with inputs, because the compiler does not allocate them. The
A64 tables have only the SIMD lines that the kernel and its models use:
`ldr q` and `str q`, `orr` and `ext` of two vectors, and `fmov` from `d`
to a general register, the lines that blend pixels, and the lines of AES,
of GCM, and of SHA-256. The lines that blend pixels are `umull`, `umull2`,
`umlal`, and `umlal2` of vectors, `uzp2`, `sli` and `sri` of vectors, and
`dup` of a general register, whose view is `x` for the arrangement `2d`
and else `w`. The lines of AES, of GCM, and of SHA-256 are `aese` and
`aesmc`, `pmull` and `pmull2` of 64-bit elements, `sha256h`, `sha256h2`,
`sha256su0`, and `sha256su1`, and the SIMD lines with them: `eor`, `and`,
and `add` of vectors, `rev32` and `rev64`, `tbl` of one register, `shl`,
`ushr`, and `sshr`, `movi` of bytes, `dup` and `ins` of an element,
`ldr q` and `str q` with a post-index, `ldur q` and `stur q`, and `ld1`
and `st1` of a list of registers. The ML-KEM code uses some of these
lines, such as `uzp2`, `sli`, and `dup` of a general register. It also
uses `sub`, `mul`, `sqrdmulh`, and `cmhi` of vectors, and `mul`, `mls`,
`sqdmulh`, and `sqrdmulh` by element. In a line by element, the register
of an element `h` is one of v0 to v15. The ML-KEM code also uses `smull`,
`smull2`, `smlal`, and `smlal2` of vectors, and `trn1`, `trn2`, `zip1`,
`zip2`, and `uzp1`. It also uses `xtn`, `shrn`, and `srshr` of vectors,
`bic` of an immediate of 16-bit elements, `cnt`, and `uaddlv`. It also
uses `ins` of a general register, whose view is `x` for an element `d`
and else `w`, and `fmov` from `s` to a general register. For loads and
stores, it also uses `ld3` and `st3` of three registers with a
post-index, and `ldr q` with a register offset. The ML-KEM code does not
use `xtn2` and `shrn2`, but the tables have them, because they have the
encodings of `xtn` and `shrn`. Floating point is not in the language, so
the tables have no floating-point line.

A list of registers, such as `{ v0.4s, v1.4s }`, is in one line, so its
`}` does not end the block. A list holds only registers, so a `{` in a
list is an error. An element, such as `v1.d[1]`, has its index after the
arrangement.

A function in the section `.el0` can have each SIMD line, because EL0 code
uses the SIMD registers, and the kernel keeps them for each thread. This
function gives the OR of the four 64-bit halves of `v0` and `v1`:

```wyst
#[section(.el0)]
fn halves() -> u64 {
  return asm -> value {
    orr v0.16b, v0.16b, v1.16b
    ext v1.16b, v0.16b, v0.16b, #8
    orr v0.16b, v0.16b, v1.16b
    fmov value.x, d0
  }
}
```

This function multiplies each byte of four pixels by `part` over 256:
`umull` and `umull2` give the products in 16 bits, and `uzp2` takes the
high byte of each:

```wyst
#[section(.el0)]
fn darken(pixels: @var [4]u32, part: u64) {
  asm(pixels, part) {
    dup v1.16b, part.w
    ldr q0, [pixels]
    umull v2.8h, v0.8b, v1.8b
    umull2 v3.8h, v0.16b, v1.16b
    uzp2 v0.16b, v2.16b, v3.16b
    str q0, [pixels]
  }
}
```

A line by element takes one element of a register for each lane. This
function multiplies each of eight 16-bit numbers by `factor`: `ins` puts
`factor` in element 0 of `v1`, and `mul` multiplies each lane of `v0` by
that element:

```wyst
#[section(.el0)]
fn scale(numbers: @var [8]u16, factor: u64) {
  asm(numbers, factor) {
    ldr q0, [numbers]
    ins v1.h[0], factor.w
    mul v0.8h, v0.8h, v1.h[0]
    str q0, [numbers]
  }
}
```

Outside `.el0`, a SIMD line can only load or store a full SIMD register,
with `ldr q` or `str q`. Thus the kernel keeps the registers of a thread,
and changes none of them:

```wyst fails
fn mix() {
  asm {
    orr v0.16b, v0.16b, v1.16b
  }
}
```

```text
main.wyst:3:5: error: outside section `.el0`, an `asm` line can name a SIMD register only to load or store it whole, with `ldr q` or `str q`
```

An inline function of a module that a line `functions m in .el0` of the
layout puts in `.el0` can have each SIMD line. Only a function of `.el0`
can call it, as [Calls between
sections](/docs/layout-files/#calls-between-sections) gives, so no SIMD
line of `.el0` comes into code at EL1. This inline function puts the XOR
of two blocks of 16 bytes in the first block:

```wyst graphics/blend.wyst
#[inline]
pub fn mix(pair: @var [4]u64) {
  asm(pair) {
    ldr q0, [pair]
    ldr q1, [pair, #16]
    eor v0.16b, v0.16b, v1.16b
    str q0, [pair]
  }
}
```

With a layout that puts `graphics.blend` in `.el0`:

```layout check
entry main._start at 0x4008_0000
region ram: readwrite at 0x4008_0000 size 0x0001_0000
section .text: code in ram align 16
section .el0: code in ram after .text align 16
functions graphics in .el0
```

a function of `.el0` calls it:

```wyst
import graphics.blend

#[section(.el0)]
fn draw(pair: @var [4]u64) {
  blend.mix(pair)
}
```

A SIMD register holds no value of the language, and a call can change it,
so the code keeps such values in memory between two blocks. This function
does one round of AES on the 16 bytes at `block`:

```wyst
#[section(.el0)]
fn round(block: @var [16]u8, key: @[16]u8) {
  asm(block, key) {
    ld1 { v0.16b }, [block]
    ld1 { v1.16b }, [key]
    aese v0.16b, v1.16b
    aesmc v0.16b, v0.16b
    st1 { v0.16b }, [block]
  }
}
```
