---
title: Enums and bit structs
summary: Named values of a bit field, and named bits of an integer.
---

## Enums

An enum gives names to values, in place of numbers: the values of a bit
field, and kinds, such as the kinds of a kernel object. It has a backing
type `uN`, and each variant has a tag, the integer after `=`, that fits
in it. An enum without a backing type, a variant without a tag, and a tag
that is not an integer literal are errors:

```wyst
enum Shareability: u2 {
  Non = 0
  Outer = 2
  Inner = 3
}
```

No two variants have the same name or the same tag. A variant name can
start with a digit, such as `16K`. Such a name is valid only after `.` and
as a variant, so a reader does not take it for a number:

```wyst
enum Granule: u2 {
  4K = 0
  64K = 1
  16K = 2
}
```

A field of enum type takes `.Variant`, such as `TG0 = .16K`, or a value
of the enum type. It does not take an integer, so code cannot write a
reserved value that has no variant. A read of an enum field gives a value
of the enum.

`==` and `!=` compare two values of one enum, also of an
[enum with values](#enums-with-values). A variant takes the enum of the
other operand. A variant without a value can be either operand, and a
variant with a value only the right operand, as
[Enums with values](#enums-with-values) gives:

```wyst
enum Granule: u2 {
  4K = 0
  64K = 1
  16K = 2
}

#[sysreg]
const TCR_EL1: readwrite u64 {
  TG0: Granule at 14..=15
}

fn uses_16k() -> bool {
  return TCR_EL1.read().TG0 == .16K
}
```

No other operator takes an enum. `widen(e)` gives the tag of `e` as an
integer of at least its width, such as `widen(TCR_EL1.read().TG0)`.

## Enum values

An enum is a type of values. A parameter, a local `const` or `var`, a
module variable, a result, and a field of a plain struct can have an enum
type, as a bit field and a module constant can. A module variable and a
field of a plain struct need a backing type of 8, 16, 32, or 64 bits, as
memory holds:

```wyst
enum Kind: u16 {
  Free = 0
  Memory = 1
  Channel = 2
}

struct Slot {
  object: u64
  kind: Kind
}

fn take(slot: @var Slot, kind: Kind) -> bool {
  if load(@slot.kind) != .Free {
    return false
  }

  store(@slot.kind, kind)

  return true
}

fn grant(slot: @var Slot) -> bool {
  return take(slot, .Memory)
}
```

A value of an enum can have a tag that no variant has. The hardware can
hold one in a field, and another domain can write one in a message. Thus
a `match` on an enum takes the variants as its patterns, and `_` takes
each other value:

```wyst
enum Call: u16 {
  Wait = 4
  Send = 11
}

#[sysreg]
const ESR_EL1: readonly u64 {
  imm16: Call at 0..=15
}

fn known() -> bool {
  match ESR_EL1.read().imm16 {
    .Wait, .Send { return true }
    _ { return false }
  }
}
```

An enum is also the type of the value of `Some` of an
[`Option`](/docs/options/), as in `Option<Call>`, also in memory and in
a module variable.

A module variable of an enum type has the tag of a variant as its first
value:

```wyst
enum Mode: u8 {
  Idle = 1
  Busy = 2
}

var mode: Mode = .Idle

pub fn start() -> bool {
  if mode == .Busy {
    return false
  }

  mode = .Busy

  return true
}
```

An assignment can also give the variable a value from memory or from a
device, so a read of it can give a tag that no variant has, as a `load`
can. In a [constant table](/docs/constants-and-variables/#constant-tables),
each value that the literal gives has the tag of a variant. `[]` and a
field that the literal does not name are 0, also when no variant of an
enum without values has the tag 0.

## Enums with values

A variant can hold one value, of the type in `(...)` after its name. Such
an enum is an enum with values: a kind and the number that goes with it
are one value, such as a button of a column and the slot of the column.
`.V(v)` gives a value of the enum with the tag of `V` and the value `v`,
and `.V` gives a variant without a value:

```wyst
enum Button: u8 {
  None = 0
  Back(u64) = 1
  Close(u64) = 2
  Open = 3
}

fn under(slot: u64, x: u64) -> Button {
  if x < 40 {
    return .Back(slot)
  }

  if x < 80 {
    return .Close(slot)
  }

  return .None
}
```

The value of a variant is `u8` to `u64`, `i8` to `i64`, an enum
without values of `u8` to `u64`, or an address, as
[Addresses in variants](#addresses-in-variants) gives, so that memory holds
it. A variant has at most one value. A value of `i8`, `i16`, or `i32` keeps
its sign in memory:

```wyst
enum Step: u8 {
  None = 0
  Lines(i16) = 1
  Pixels(i32) = 2
}

struct Wheel {
  step: Step
}

fn scroll(wheel: @var Wheel, lines: i16) {
  store(@wheel.step, .Lines(lines))
}

fn moved(wheel: @Wheel) -> i64 {
  match load(@wheel.step) {
    .Lines(n) { return widen(n) * 24 }
    .Pixels(n) { return widen(n) }
    _ { return 0 }
  }
}
```

An enum with values is the type of a parameter, a local `const` or `var`,
a result, an `if` or `match` value, a module constant, a module variable,
a field of a plain struct, an element of an array, and the target of an
address. As a value, it takes two
registers, as an `Option` does: the tag, and the value of its variant.
`.None`, a variant without a value, gives the value 0. In memory, it is a
struct of the tag and the value, which starts at the next multiple of the
alignment of the widest value, so `Button` has 16 bytes:

```wyst
enum Button: u8 {
  None = 0
  Back(u64) = 1
  Open = 3
}

struct State {
  count: u8
  pushed: Button
}

static_assert(size_of(Button) == 16 && field_offset(State, pushed) == 8)

fn press(state: @var State, slot: u64) {
  store(@state.pushed, .Back(slot))
}
```

A `store` writes the tag and the value, each in a word of the width of
the wider of the two. Thus `.Back(slot)` and `.None` write 0 in each byte
of padding, and `.None` writes 0 in its value. A value from a `load`
writes the bytes of the value that the `load` read, also for a variant
without a value. A `load` gives the tag and the value as they are, so a
tag that no variant has goes to the arm `_` of a `match`.

`match` takes the tag and the value. `.V(v)` gives the value of `V`
to the new local `v`, or to no local with `.V(_)`. An arm with two or more
patterns gives the same local in each pattern, or no local:

```wyst
enum Button: u8 {
  None = 0
  Back(u64) = 1
  Close(u64) = 2
  Open = 3
}

struct State {
  pushed: Button
}

fn slot_of(state: @State) -> u64 {
  match load(@state.pushed) {
    .Back(slot), .Close(slot) { return slot }
    _ { return 0 }
  }
}
```

`==` and `!=` compare two values of the enum. Two values are equal when
they have the same tag, and the variant of the tag has no value or their
values are equal. A value from memory keeps only the bits of the type of
the value of its variant, as for `match`, and a tag that no variant has
holds no value. `x == .V` of a variant without a value reads only the tag
of `x`. `.V(v) == x`, with the variant with a value as the left operand,
is an error: write `x == .V(v)`, as `closing` does:

```wyst
enum Button: u8 {
  None = 0
  Back(u64) = 1
  Close(u64) = 2
  Open = 3
}

struct State {
  pushed: Button
}

fn pushed(state: @State, button: Button) -> bool {
  return load(@state.pushed) == button
}

fn closing(state: @State, slot: u64) -> bool {
  return load(@state.pushed) == .Close(slot)
}

fn idle(state: @State) -> bool {
  return load(@state.pushed) == .None
}
```

Each other operator and `widen` take only an enum without values:

```wyst fails
enum Button: u8 {
  None = 0
  Back(u64) = 1
}

fn before(a: Button, b: Button) -> bool {
  return a < b
}
```

```text
main.wyst:7:12: error: `<` needs integers, found Button; an enum takes only `==` and `!=`
```

A bit field holds only an enum without values.

A module constant, a module variable, a value in a
[constant table](/docs/constants-and-variables/#constant-tables), and the
value of `Some` of an [`Option`](/docs/options/) can be an enum with
values. A constant, a first value, and a value in a table are a variant
with a constant value, or a constant of the enum:

```wyst
enum Key: u8 {
  None = 0
  Letter(u8) = 1
  Arrow(i8) = 2
}

const left: Key = .Arrow(-1)
const row: [3]Key = [.Letter(0x61), left, .None]

var last: Key = .None
var held: Option<Key> = .None

pub fn press(place: u64) {
  if place < 3 {
    last = load(@row[place])
    held = .Some(last)
  }
}

pub fn release() -> Option<Key> {
  const key = held
  held = .None

  return key
}

pub fn letter() -> u8 {
  match last {
    .Letter(byte) { return byte }
    _ { return 0 }
  }
}
```

An `Option` of an enum with values takes three registers: its tag, and
the tag and the value of the enum. `==` and `!=` do not take such an
`Option`, and a `Result` of an enum with values is not implemented now.

In a constant table, `[]` and a field that the literal does not name give
the tag 0 and the value 0. Zeros that are no variant are an error:

```wyst fails
enum Key: u8 {
  Letter(u8) = 1
  Arrow(i8) = 2
}

const row: [3]Key = []
```

```text
main.wyst:6:21: error: `[]` gives 0 in each element of `[3]Key`, and no variant of enum `Key` has the tag 0
```

### Addresses in variants

The value of a variant can be the address of a record. A kind and the record
of that kind are then one value, and `match` gives the address with the type of
its variant, so code cannot take a record of one kind for that of another:

```wyst
struct Memory {
  size: u64
}

struct Channel {
  queued: u64
}

enum Object: u16 {
  Free = 0
  Memory(@var Memory) = 1
  Channel(@var Channel) = 2
  Line(u64) = 3
}

struct Slot {
  object: Object
  rights: u16
}

static_assert(size_of(Slot) == 24)

fn name(slot: @var Slot, memory: @var Memory) {
  store(slot, { object = .Memory(memory), rights = 1 })
}

fn clear(slot: @var Slot) {
  match load(@slot.object) {
    .Memory(memory) { store(@memory.size, 0) }
    .Channel(channel) { store(@channel.queued, 0) }
    _ {}
  }
}
```

The address is one that a
[field can hold](/docs/addresses/#addresses-in-memory): `@T` or `@var T`,
where `T` is `u8` to `u64`, `i8` to `i64`, or a plain struct. A struct of the
same module comes before the enum. A variant of a `pub` enum takes only a `pub`
struct, and an enum with an address of another struct is local to its module,
as that struct is. In memory, the address is one word of 8 bytes. A tag that no variant
has goes to the arm `_`, which gets no address. As each `load` of an address
does, the `load` of the enum asserts the address of its variant, so keep such
an enum only in memory that hostile code cannot write.

Through a [read-only address](/docs/addresses/#read-only-addresses), each
address of the enum is read-only too: the `match` gives `@T` for `@var T`, and
the value is not a value of the enum with writable addresses:

```wyst fails
struct Memory {
  size: u64
}

enum Object: u16 {
  Free = 0
  Memory(@var Memory) = 1
}

struct Slot {
  object: Object
}

fn object_of(slot: @Slot) -> Object {
  return load(@slot.object)
}
```

```text
main.wyst:15:10: error: expected Object, found Object of read-only addresses
```

A constant of a variant with an address is not implemented now, also in a
constant table or as the first value of a module variable. A module variable
can start with another variant, such as `.Free`, and take the address in an
assignment.

## Enum constants

A constant of an enum type
takes `.Variant` or a constant of the same enum type. Thus one module
gives the value of a field that another module writes, such as a fact of
the target hardware.

A module that imports module `m` names the `pub` enum `E` of `m` as `m.E`:

```wyst platform/target.wyst
pub enum PhysicalBits: u3 {
  36Bits = 1
  40Bits = 2
  42Bits = 3
}

// The CPU of the target has 40-bit physical addresses.
pub const physical_bits: PhysicalBits = .40Bits
```

```wyst
import platform.target

#[sysreg]
const TCR_EL1: readwrite u64 {
  IPS: target.PhysicalBits at 32..=34
}

fn init() {
  TCR_EL1.write(IPS = target.physical_bits)
}
```

A constant of an enum type does not take an integer:

```wyst fails
enum Granule: u2 {
  4K = 0
  64K = 1
  16K = 2
}

const granule: Granule = 3
```

```text
main.wyst:7:26: error: expected Granule, found an integer
```

## Bit structs

A `#[bits] struct` gives names to the bits of an integer, such as an
entry of a translation table or the size of a display. The type after `:`
is the backing type, and the body has bit fields, as a register has:

```wyst
enum EntryType: u2 {
  Block = 1
  Page = 3
}

enum Shareability: u2 {
  Non = 0
  Outer = 2
  Inner = 3
}

#[bits]
struct Entry: u64 {
  Type: EntryType    at 0..=1
  SH:   Shareability at 8..=9
  AF:   bool         at 10    = true
  UXN:  bool         at 54
}

const code: Entry = { Type = .Page, SH = .Inner }
const data: Entry = { Type = .Page, SH = .Inner, UXN = true }

static_assert(code == 0x703)
static_assert(data.UXN)
```

- The backing type is `u8`, `u16`, `u32`, or `u64`. For another width,
  use the next of these types and leave the high bits without a field.
- The fields follow the rules of a register map, inside the backing type.
  A field with `= value` is fixed, and a bit position can be a
  [constant that the compiler computes](/docs/registers/#computed-positions).

The compiler gives a bit struct its fields in declaration order, as it
gives a constant its value. Thus a constant of the struct type comes after
the struct:

```wyst fails
const data: Entry = { UXN = true }

#[bits]
struct Entry: u64 {
  UXN: bool at 54
}
```

```text
main.wyst:1:13: error: `Entry` is used before its declaration
```

## Literals

A literal `{FIELD = value}` makes a value of the struct type. Each field
that the literal does not name is zero, or its fixed value. The literal
cannot name a fixed field, and an enum field takes only a value of its
enum. When each field is fixed, `{}` is the only literal.

A field value can be known only at run time, such as a parameter or a
`load`. A field of type `uN` takes an integer of at most N bits, or a
wider integer that the checker proves is less than 2^N, as it proves an
[index](/docs/index-proofs/). Else `truncate` gives the low N bits:

```wyst
#[bits]
struct Size: u64 {
  WIDTH:  u16 at 0..=15
  HEIGHT: u16 at 16..=31
}

fn size(width: u64, rows: @u64) -> Size {
  if width > 4096 {
    trap()
  }
  return { WIDTH = width, HEIGHT = truncate(load(rows)) }
}
```

The code puts each such value in its field with a shift and one `orr`,
and then adds the constant bits with one `orr`. A wider value without a
proof is an error. A load from memory has only the highest value of its
type:

```wyst fails
#[bits]
struct Size: u64 {
  WIDTH:  u16 at 0..=15
  HEIGHT: u16 at 16..=31
}

fn size(rows: @u64) -> Size {
  return { WIDTH = 640, HEIGHT = load(rows) }
}
```

```text
main.wyst:8:34: error: the checker cannot prove that the field value is less than 65536
```

Each field value of a module constant is a value that the compiler
computes, such as a literal or another constant.

## Values

A bit struct is a type of its own, with names for the bits of its backing
type. A parameter, a result, a local, a local `var`, and a field of a
plain struct can have the struct type, as a module constant can. A field
of a plain struct holds the backing integer, and `load` and `store` of the
field read and write it:

```wyst
#[bits]
struct Size: u64 {
  WIDTH:  u16 at 0..=15
  HEIGHT: u16 at 16..=31
}

struct Column {
  left: u64
  sheet: Size
}

fn half(size: Size) -> Size {
  return { WIDTH = size.WIDTH / 2, HEIGHT = size.HEIGHT }
}

fn shrink(column: @var Column) {
  var size = load(@column.sheet)
  if size.WIDTH > 640 {
    size = half(size)
  }

  store(@column.sheet, size)
}
```

`x.F` reads field `F` of `x`, a value of the struct type, as from a
register snapshot: a local, a parameter, a constant, a call, or a `load`,
such as `load(@column.sheet).WIDTH`. `x` can also be `m.c`, a `pub`
constant of an imported module, or a call of a function of an imported
module that gives the struct type. A local without a type, such as
`var size` above, keeps the struct type of its value.

A position of the struct type takes only a value of that type: a literal,
`bitcast`, or a local, a parameter, a constant, a call, or a `load` of
that type. An integer, also 0, and a value of another bit struct are
errors there, so a call that gives two such arguments in the wrong order
is an error:

```wyst fails
#[bits]
struct Domain: u64 {
  INDEX: u8 at 0..=7
}

#[bits]
struct Handle: u64 {
  SLOT: u8 at 0..=7
}

fn take(domain: Domain, handle: Handle) -> u8 {
  return domain.INDEX
}

fn swapped(domain: Domain, handle: Handle) -> u8 {
  return take(handle, domain)
}
```

```text
main.wyst:16:15: error: expected Domain, found Handle
```

`bitcast` gives the struct type from an integer of its backing type, or
from another bit struct of that backing type, with no code, such as
`bitcast(load(slot))` of a `@u64`. Each other use of a value of the
struct type gives the backing type: an operand, an argument of an integer
parameter, a store to an integer, and an integer result. Thus a table of
entries can be an array of `u64`, and `frame | data` makes an entry for
the address `frame`:

```wyst
#[bits]
struct Entry: u64 {
  Valid: bool at 0
  AF:    bool at 10 = true
  UXN:   bool at 54
}

const data: Entry = { Valid = true, UXN = true }

fn map(table: @var [2048]u64, index: u64, frame: u64) {
  store(@table[index & 2047], frame | data)
}

fn executable(slot: @u64) -> bool {
  const entry: Entry = bitcast(load(slot))
  return !entry.UXN
}
```

`==` and `!=` compare two values of one struct type. An operator gives
the backing type, so `x op= v` of a local `var` of the struct type is an
error, and `x = bitcast(x | v)` changes it:

```wyst fails
#[bits]
struct Size: u64 {
  WIDTH: u16 at 0..=15
}

fn wider(size: Size) -> u16 {
  var next: Size = size
  next += 1

  return next.WIDTH
}
```

```text
main.wyst:8:3: error: expected Size, found u64; `next = bitcast(next + value)` gives Size
```

When the compiler computes a value of the struct type, each fixed field
must have its fixed value. A value at run time, such as a `load` of an
entry, keeps its bits.

The struct type is also the type of the value of `Some` of an
[`Option`](/docs/options/), also in memory and in a module variable, as
[Option fields](/docs/options/#option-fields) gives, and
`const entry = f() else { trap() }` keeps the struct type of the value.

A module variable can have the struct type. Its first value is a literal
or a constant of the type:

```wyst
#[bits]
struct Size: u32 {
  WIDTH:  u16 at 0..=15
  HEIGHT: u16 at 16..=31
}

var size: Size = { WIDTH = 1280, HEIGHT = 800 }

pub fn resize(width: u16) {
  size = { WIDTH = width, HEIGHT = size.HEIGHT }
}
```

## pub and linear

`pub` before `struct` lets each module that imports the module name the
type as `m.S`, as the type of a parameter, a local, a result, a constant,
and a field. `linear` before `struct` makes the type linear: no path that
returns drops a value, and only the module that declares the type
consumes it, as [Linear values](/docs/functions/#linear-values) gives.

```wyst platform/interrupts.wyst
#[bits]
pub struct Flags: u8 {
  READY: bool at 0
}

#[bits]
pub linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

pub fn end(interrupt: xfer Interrupt) {
  _ = interrupt
}
```

```wyst
import platform.interrupts

const ready: interrupts.Flags = { READY = true }

fn take(interrupt: xfer interrupts.Interrupt) -> u16 {
  const number = interrupt.NUMBER
  interrupts.end(xfer interrupt)

  return number
}
```

A linear value is not its backing integer: a field read, such as
`interrupt.NUMBER`, gives its bits, and `bitcast` does not give a linear
value. A `#[bits]` struct that is not `pub` is local to its module:

```wyst platform/entries.wyst
#[bits]
struct Entry: u64 {
  Valid: bool at 0
}
```

```wyst fails
import platform.entries

fn map(entry: entries.Entry) {}
```

```text
main.wyst:3:23: error: struct `Entry` of module `platform.entries` is not `pub`
```

Thus a `pub` function that takes or gives a value of such a struct, also
in an `Option`, and a `pub` constant or constant table of it, are
errors, because each would give another module the fields of the struct, as for a plain struct in
[pub structs](/docs/structs/#pub-structs). Make the struct `pub`:

```wyst fails
#[bits]
struct Mode: u32 {
  READY: bool at 0
}

pub const ready: Mode = { READY = true }
```

```text
main.wyst:6:18: error: a `pub` constant cannot have struct `Mode`, which is not `pub`, in its type
```

A `linear` register map is an error, because a register map is not a
value.
