---
title: Optional values
summary: Option results, parameters, locals, constants, variables, fields, and values, match, else blocks, the ? operator, and Result values.
---

## Option

`Option<T>` is a value of type `T`, or no value. `T` is a value type, an
enum, also with values, a `#[bits]` struct, an address type, a slice type,
a `string`, or a [struct value](/docs/structs/#struct-values) of at most 7
registers, as
[Options of structs and slices](#options-of-structs-and-slices) shows. Its
variants are `.Some(value)` and `.None`. An `Option` is the type of a
function result, of a parameter, of a local `const`, of a local `var`, as
[Option variables](#option-variables) shows, and of a module constant.
Memory and a module variable hold an `Option` of a `bool`, of an integer,
of an enum, of a `#[bits]` struct, or of an address, and
memory also holds an `Option` of a struct value, as
[Option fields](#option-fields) and
[Option constants and variables](#option-constants-and-variables) show.
The output `Option<u64>` of an `asm` block is also an `Option`, as
[Assembly](/docs/assembly/#option-outputs) shows.

```wyst
const slots: u64 = 8

fn find(table: @[slots]u64, key: u64) -> Option<u64> {
  for i in 0 ..< slots {
    if load(@table[i]) == key {
      return .Some(i)
    }
  }
  return .None
}
```

`return` takes `.Some(value)`, `.None`, a call with the same result type,
an `Option` local or parameter of that type, a `load` of that type, or an
`if` or `match` value of that type, as [Option values](#option-values)
shows.

An `Option` takes the register of the tag, 0 for `None` and not 0 for
`Some`, and then the registers of the value of `Some`. `.Some(v)` gives
the tag 1, and a `load` gives the tag that memory holds. Thus an
`Option<u64>` parameter takes two of the 8 parameter registers. `else`,
`?`, and `match` take its value, and `==` and `!=` compare two of them, as
[Compare options](#compare-options) shows. No other operator takes an
`Option`.

## Unwrap with else

A call statement cannot drop an `Option`. `else` takes the value of
`.Some` of a call, of an `asm` block, of an `Option` local or parameter,
of a `load` of an `Option` in memory, of a module constant or a module
variable of an `Option`, or of an `if` or `match` value:

```wyst
const slots: u64 = 8

fn find(table: @[slots]u64, key: u64) -> Option<u64> {
  for i in 0 ..< slots {
    if load(@table[i]) == key {
      return .Some(i)
    }
  }
  return .None
}

var total: u64 = 0

fn add(table: @[slots]u64, key: u64) {
  const index = find(table, key) else { return }
  total += index

  find(table, 0) else { trap() }
}
```

`const index = find(table, key) else { return }` gives the value of
`.Some` to `index`. When the result is `.None`, the `else` block runs. That
block cannot use `index`, and it must not reach its end. As a path of a
[function](/docs/functions/#results) does, it ends with `return`, a call to
a `never` function such as `trap()`, `for {}`, or an `asm -> never` block.

`find(table, 0) else { trap() }` drops the value of `.Some`. It states that
the key must be in the table.

`else` also takes the `load` of an integer field with a limit, as
[Fields with a limit](/docs/structs/#fields-with-a-limit) gives. The
block runs in place of the trap when the value is not below the limit, so
a bad value in memory that another domain writes does not stop the code:

```wyst
// A note of another domain, which can be hostile.
struct Note {
  #[below(8)] slot: u64
}

fn mark(table: @var [8]u64, note: @Note) -> bool {
  const slot = load(@note.slot) else { return false }
  store(@table[slot], 1)

  return true
}
```

`?` does not take such a `load`, because its value is not an `Option`.

`return value else { ... }` returns the value of `.Some`, so the function
has the result type of that value, as `const x: T = value else { ... }`
has:

```wyst
const slots: u64 = 8

fn find(table: @[slots]u64, key: u64) -> Option<u64> {
  for i in 0 ..< slots {
    if load(@table[i]) == key {
      return .Some(i)
    }
  }
  return .None
}

fn index(table: @[slots]u64, key: u64) -> u64 {
  return find(table, key) else { trap() }
}
```

## match

`const x = f()` keeps the `Option` of the call in the local `x`. `match`
runs the arm of its variant. The pattern `.Some(v)` gives the value of
`Some` to the new local `v`, and `.Some(_)` gives it to no local. `_` is
the arm of each variant that no arm above it names:

```wyst
fn pick(x: u8) -> Option<u8> {
  if x > 4 {
    return .Some(x)
  }
  return .None
}

var count: u8 = 0

fn note(found: Option<u8>) {
  match found {
    .Some(v) { count += v }
    .None {}
  }
}

fn twice(x: u8) -> u8 {
  const found = pick(x)
  note(found)

  return match pick(x + 1) {
    .Some(v) { v }
    _ { 0 }
  }
}
```

An arm can have two patterns, with `,` between them, as in
`.Some(_), .None`. Such an arm runs for each variant, so no pattern of it
gives a local, and its code comes one time, with no test:

```wyst
var seen: u64 = 0

fn count(found: Option<u8>) {
  match found {
    .Some(_), .None { seen += 1 }
  }
}
```

```wyst fails
fn count(found: Option<u8>) -> u8 {
  match found {
    .Some(v), .None { return 1 }
  }
}
```

```text
main.wyst:3:11: error: an arm with two or more patterns in a `match` on an `Option` gives no local, so `v` must be `_`
```

A `match` statement can omit an arm, and then no arm runs for that
variant. A `match` value has an arm for each variant, or `_`. `match`
also takes a call directly, as `match pick(x + 1)` does, a `load`, a
module constant or a module variable, and an `if` or `match` value.

## Compare options

`==` and `!=` compare two `Option` values of one type. `.None` is equal
only to `.None`, and `.Some(a)` is equal to `.Some(b)` when `a == b`. A
variant takes its type from the other operand, as in
`find(table, key) != .None`. `.None` can be either operand, and
`.Some(v)` only the right operand, as the end of this section gives:

```wyst
const slots: u64 = 8

fn find(table: @[slots]u64, key: u64) -> Option<u64> {
  for i in 0 ..< slots {
    if load(@table[i]) == key {
      return .Some(i)
    }
  }
  return .None
}

fn present(table: @[slots]u64, key: u64) -> bool {
  return find(table, key) != .None
}

fn first(table: @[slots]u64, key: u64) -> bool {
  return find(table, key) == .Some(0)
}

fn together(table: @[slots]u64, a: u64, b: u64) -> bool {
  return find(table, a) == find(table, b)
}
```

`==` and `!=` take an `Option` of an integer, an enum without values, an
address, or a `#[bits]` struct that is not linear. Two addresses are
equal when they are the same address. Each tag that is not 0 is `.Some`,
also a tag from memory, and `x == .None` reads only the tag of `x`. Else
the code computes the tag and the value of each operand, from left to
right, also the value `v` of `.Some(v)` when the other operand gives
`.None`. The word of an `Option` of an address in memory is its tag and
its address, so the code reads it one time:

```wyst
struct Record {
  value: u64
  next: Option<@Record>
}

fn before(record: @Record, other: @Record) -> bool {
  return load(@record.next) == .Some(other)
}

fn last(record: @Record) -> bool {
  return load(@record.next) == .None
}
```

An `Option` of another type, such as `Option<bool>`, is an error:

```wyst fails
fn same(a: Option<bool>, b: Option<bool>) -> bool {
  return a == b
}
```

```text
main.wyst:2:12: error: `==` takes an `Option` only of an integer, an enum without values, an address, or a `#[bits]` struct that is not linear, found Option<bool>
```

Operands of two types are an error:

```wyst fails
fn wide() -> Option<u64> {
  return .None
}

fn narrow() -> Option<u8> {
  return .None
}

fn same() -> bool {
  return wide() == narrow()
}
```

```text
main.wyst:10:20: error: expected Option<u64>, found Option<u8>
```

A variant takes its type from the other operand, so the checker checks
the right operand first, but the code computes the left operand first.
Thus `.Some(v)` as the left operand of `==` or `!=` is an error:

```wyst fails
fn first(found: Option<u64>) -> bool {
  return .Some(0) == found
}
```

```text
main.wyst:2:10: error: a variant with a value cannot be the left operand of `==`; write `x == .Some(v)`
```

## Must-use

An `Option` must be used. A path from an `Option` local `const` or
parameter to the end of its block, or to a `return`, a `?`, a `break`, or
a `continue` that leaves its block, must read it: with `else`, `?`,
`match`, `==`, or `!=`, as an argument, as the value of `return`, or as
the value of another local. An assignment changes a local `var`, so this
rule does not take it. A path that calls a `never` function, such as
`trap()`, needs no read. A loop body can run no time, and the code can
skip the right operand of `&&` and `||`, so a read there does not count
for a local outside it. `_ = value` and a parameter `_` cannot drop an
`Option`.

```wyst fails
fn pick(x: u8) -> Option<u8> {
  return .None
}

fn use_pick() {
  const result = pick(1)
}
```

```text
main.wyst:6:9: error: local `result` is an `Option` that a path to the end of its block does not read
```

## The ? operator

`value?` is `value else { return .None }`, so it is valid only in a
function with an `Option` result. `const x = value?` and
`var x = value?` keep the value, and the statement `value?` drops it:

```wyst
const slots: u64 = 8

fn find(table: @[slots]u64, key: u64) -> Option<u64> {
  for i in 0 ..< slots {
    if load(@table[i]) == key {
      return .Some(i)
    }
  }
  return .None
}

fn distance(table: @[slots]u64, a: u64, b: u64) -> Option<u64> {
  const i = find(table, a)?

  const j = find(table, b)?
  return .Some(j - i)
}
```

`?` is only the whole value of a statement, of `const`, of `var`, or of
`_ =` now.
`?` gives the value of `.Some`, not an `Option`, so `else` or a second `?`
cannot follow it. Thus `return value?` is an error: `?` needs an `Option`
result, and the value of `.Some` is not an `Option`. A `?` in a block of
an `if` or `match` value returns `.None` from the function, as
[Option values](#option-values) shows.

## Undo

`const x = value undo { ... }` in a function with an `Option` result
gives `x` a block that runs before each later return of `.None` in the
scope of `x`: a `return .None`, a `?`, an `else` block that returns
`.None`, and a return of an `Option` value that is `.None`. Thus a
function that takes several things, and then fails at a later step,
gives back each thing that it took in one place, and each later step is
one `?`:

```wyst
const slots: u64 = 8

// The slots that `take` gave out, one bit for each slot.
var used: u64 = 0

// Takes the lowest free slot.
fn take() -> Option<u64> {
  for slot in 0 ..< slots {
    if used & (1 << slot) == 0 {
      used |= 1 << slot
      return .Some(slot)
    }
  }
  return .None
}

fn give(slot: u64) {
  used &= ~(1 << (slot & 63))
}

// Takes three slots, and gives them in bytes 0 to 2 of the result. When
// no third slot is free, gives back the first two.
fn three() -> Option<u64> {
  const a = take()? undo { give(a) }
  const b = take()? undo { give(b) }

  const c = take()?
  return .Some(a | b << 8 | c << 16)
}
```

When the third `take` gives `.None`, its `?` runs the block of `b` and
then the block of `a`: the blocks of a scope run from the last to the
first. The `?` of the value of `a` runs no block, because the block of
`a` comes after it. A return of `.Some` runs no block, and neither does
`trap()`: the function then keeps what it took.

`undo` comes after the value on its line, as `else` does, and the value
can end with `?`. The block can use `x`. It is a clause and not a
statement, so no step that can fail comes between a value and its block.
The block is in scope to the end of the block that declares `x`, so the
block of a name in a loop ends with the pass. A loop that takes one
thing in each pass keeps its `else` block, because one block after the
loop does not know the number of the passes.

The block runs before a return, so it cannot exit. It has no `return`,
`break`, `continue`, or `?`, also in a loop in the block:

```wyst fails
fn take() -> Option<u64> {
  return .Some(1)
}

fn give(slot: u64) {}

fn two() -> Option<u64> {
  const a = take()? undo {
    give(a)
    return .Some(a)
  }

  const b = take()?
  return .Some(a + b)
}
```

```text
main.wyst:10:5: error: an `undo` block cannot exit, so it cannot have `return`
```

A function without an `Option` result has no `undo`.

The block can give away a [linear value](/docs/functions/#linear-values)
with `xfer`. It gives the value away on each path that runs the block, so
a `?` after the clause does not drop the value. The path that returns
`.Some` gives the value away as each other path does, after its last step
that can fail:

```wyst
#[bits]
linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

fn alloc() -> Option<Frame> {
  return .Some({ ADDRESS = 0x4000_0000 })
}

fn free(frame: xfer Frame) {
  _ = frame
}

// Puts the frame in a table, which then holds it.
fn keep(frame: xfer Frame) {
  _ = frame
}

fn find() -> Option<u64> {
  return .Some(1)
}

fn map() -> Option<u64> {
  const frame = alloc()? undo { free(xfer frame) }
  const n = find()?
  keep(xfer frame)

  return .Some(n)
}
```

A return of `.None` after a path gave the value away is an error, because
the block would use the value again:

```wyst fails
#[bits]
linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

fn alloc() -> Option<Frame> {
  return .Some({ ADDRESS = 0x4000_0000 })
}

fn free(frame: xfer Frame) {
  _ = frame
}

fn keep(frame: xfer Frame) {
  _ = frame
}

fn find() -> Option<u64> {
  return .Some(1)
}

fn map() -> Option<u64> {
  const frame = alloc()? undo { free(xfer frame) }
  keep(xfer frame)

  const n = find()?
  return .Some(n)
}
```

```text
main.wyst:26:13: error: the `undo` block that this return of `.None` runs uses linear local `frame`, which this path gave away at main.wyst:24:13
```

A block that only lends the value or reads a field of it gives the same
error when a path gave the value away before the return. So do two
blocks that each give the value away: the blocks run from the last to the
first, so the earlier block uses the value after the later block gave it
away:

```wyst fails
#[bits]
linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

fn alloc() -> Option<Frame> {
  return .Some({ ADDRESS = 0x4000_0000 })
}

fn free(frame: xfer Frame) {
  _ = frame
}

fn find() -> Option<u64> {
  return .Some(1)
}

fn map() -> Option<u64> {
  const frame = alloc()? undo { free(xfer frame) }
  const n = find()? undo { free(xfer frame) }

  const m = find()?
  free(xfer frame)

  return .Some(n + m)
}
```

```text
main.wyst:22:13: error: the `undo` block that this return of `.None` runs uses linear local `frame`, which this path gave away at main.wyst:20:38
```

`undo` in a block of an `if` or `match` value is an error. The value of the block can be the `.None` of a `return` after the end of
the block, and the scope of the name ends with the block, so no block
would run. Declare the name in a block of an `if` or `match` statement,
and `return` there.

## Option values

An `if` or `match` value can be an `Option`. Its value takes two
registers, as the result of a call does, so it goes where such a result
goes: `return`, a local, an argument, a `store`, and the value of `else`,
`?`, and `match`. A variant takes its type from its position, so a value
of `return` gives `.Some` and `.None` the result type. Thus a call that
tries a second source when the first gives `.None`, and a call that puts
a key in a free slot when it does not find the key, are each one value.
The `?` in the block returns `.None` when no slot is free:

```wyst
const slots: u64 = 8

fn find(table: @[slots]u64, key: u64) -> Option<u64> {
  for i in 0 ..< slots {
    if load(@table[i]) == key {
      return .Some(i)
    }
  }
  return .None
}

fn either(first: @[slots]u64, second: @[slots]u64, key: u64) -> Option<u64> {
  return match find(first, key) {
    .Some(i) { .Some(i) }
    .None { find(second, key) }
  }
}

fn slot(table: @var [slots]u64, key: u64) -> Option<u64> {
  return match find(table, key) {
    .Some(i) { .Some(i) }
    .None {
      const i = find(table, 0)?
      store(@table[i & (slots - 1)], key)
      .Some(i)
    }
  }
}
```

Each block gives an `Option` of one type, so `Option<u64>` and
`Option<u8>` in two arms are an error:

```wyst fails
fn wide() -> Option<u64> {
  return .None
}

fn narrow() -> Option<u8> {
  return .None
}

fn pick(k: u64) -> Option<u64> {
  return match k {
    0 { wide() }
    _ { narrow() }
  }
}
```

```text
main.wyst:12:9: error: expected Option<u64>, found Option<u8>
```

## Options of structs and slices

An `Option` of a struct value or of a slice gives more than one value
from one call, such as a number and the place after it, or `.None` when
no value is there, so no value of the struct stands for "none". The value takes the register of the tag
and then each register of the struct value, or the address and the
length of the slice. The name of `.Some(v)`, and the local of `else`
and of `?`, stands for those registers, as a struct or a slice local does,
so `v.next` reads a field and `len(v)` gives the length:

```wyst
pub struct Part {
  value: u64
  next: u64
}

fn digits(text: @[]u8, at: u64) -> Option<Part> {
  var value: u64 = 0

  var next = at
  for next < len(text) {
    const byte = load(@text[next])
    if byte < '0' || byte > '9' {
      break
    }

    value = value * 10 + widen(byte - '0')
    next += 1
  }

  if next == at {
    return .None
  }

  return .Some({ value = value, next = next })
}

fn after(text: @[]u8, at: u64) -> Option<@[]u8> {
  if at > len(text) {
    return .None
  }
  return .Some(@text[at ..])
}

fn minutes(text: @[]u8) -> Option<u64> {
  const hours = digits(text, 0)?
  const rest = after(text, hours.next + 1)?
  const minutes = digits(rest, 0) else { return .None }
  return .Some(hours.value * 60 + minutes.value)
}
```

A value takes at most 8 registers, so a struct in an `Option` takes at
most 7:

```wyst fails
struct Eight {
  a: u8
  b: u8
  c: u8
  d: u8
  e: u8
  f: u8
  g: u8
  h: u8
}

fn first() -> Option<Eight> {
  return .None
}
```

```text
main.wyst:12:22: error: an `Option` of struct `Eight`, whose value takes 8 registers, takes 9, but a value takes at most 8
```

An `Option<string>` takes the register of the tag and the register of the
[`string`](/docs/values/#strings):

```wyst
fn reason(code: u16) -> Option<string> {
  return match code {
    404 { .Some("Not Found") }
    503 { .Some("Service Unavailable") }
    _ { .None }
  }
}

fn reason_length(code: u16) -> u64 {
  const text = reason(code) else { return 0 }
  return len(text)
}
```

## Option variables

A local `var` can hold an `Option` of each type that `Option` takes. It
has a local for the tag and one for each register of the value of
`.Some`, also of a struct or of a slice. An assignment gives a value to
each of them, so `best = .Some(value)` keeps a value that a loop found:

```wyst
const slots: u64 = 8

fn largest(table: @[slots]u64) -> Option<u64> {
  var best: Option<u64> = .None

  for i in 0 ..< slots {
    const value = load(@table[i])

    match best {
      .Some(b) {
        if value > b {
          best = .Some(value)
        }
      }
      .None { best = .Some(value) }
    }
  }

  return best
}
```

The name of `.Some(b)` in a `match` on a `var`, and the local of
`const b = best else { ... }`, get a copy of the value, because the arm
or the scope of the local can change the `var`, as `best = .Some(value)`
does in the arm of `.Some(b)`. A local `var` of an `Option` of an address
goes along a list, as [Lists](/docs/addresses/#lists) shows.

`var x = value else { ... }` gives the value of `.Some` to a new local
`var`, as `const x = value else { ... }` gives it to a local `const`, and
`var x = value?` does the same with `?`:

```wyst
fn pick(x: u8) -> Option<u8> {
  if x > 4 {
    return .Some(x)
  }
  return .None
}

fn halvings(x: u8) -> u8 {
  var count: u8 = 0

  var n = pick(x) else { return 0 }
  for n > 1 {
    n = n / 2
    count += 1
  }

  return count
}
```

The `else` block cannot use the name, because the `Option` gave it no
value:

```wyst fails
fn pick(x: u8) -> Option<u8> {
  return .None
}

fn next(x: u8) -> u8 {
  var n = pick(x) else { return n }
  n += 1

  return n
}
```

```text
main.wyst:6:33: error: unknown name `n`
```

## Option fields

Memory holds an `Option<T>` with `T` a `bool`, an integer, an enum,
a `#[bits]` struct, or a
[struct value](/docs/structs/#struct-values), as
[Options of struct values in memory](#options-of-struct-values-in-memory)
shows: a field of a [plain struct](/docs/structs/), an element of an
array, and the target of an address. Its layout is that of an
[enum with values](/docs/enums-and-bit-structs/#enums-with-values) of
`u8`: the tag, a `u8`, in a word of the alignment of `T`, and then the
value of `.Some`. An `Option` of a linear `#[bits]` struct has another
layout and its own rules, as
[Linear values in memory](/docs/functions/#linear-values-in-memory) gives. Thus an `Option<u64>` has 16 bytes, and an
`Option<u8>` has 2. The tag 0 is `.None`, and each other tag is `.Some`,
so each byte in memory gives a value, and memory of zeros is `.None`.

```wyst
struct State {
  count: u64
  hover: Option<u64>
  keys: [4]Option<u8>
}

static_assert(size_of(State) == 32 && field_offset(State, keys) == 24)

const state: u64 = 0x4008_8000
const own: @var State = bitcast(state)

fn enter(slot: u64) {
  store(@own.hover, .Some(slot))
}

fn outlined(slot: u64) -> bool {
  return load(@own.hover) == .Some(slot)
}

fn release(key: u64) -> Option<u8> {
  if key >= 4 {
    return .None
  }

  const holder = load(@own.keys[key])
  store(@own.keys[key], .None)

  return holder
}
```

`load` gives the `Option` in memory, and `match`, `else`, `?`, `==`, `!=`,
a local, an argument, and `return` take it. `match`, `else`, and `?` test
the tag, and load the value only for `.Some`. `store` writes the tag and
the value, each in its full word: `.Some(v)` writes 1 and `v`, and
`.None` writes 0 in each byte. A value from a `load`, a call, an `asm`
block, a local, or a parameter also writes 1 and the value for `.Some`,
and 0 in each byte for `.None`. Thus a message that another domain reads
keeps no old byte. A [struct literal](/docs/structs/#struct-literals) can
name an `Option` field, as in
`store(own, { count = 1, hover = .Some(3) })`.

`load` reads the tag and the value at one address. An address with a call,
a register read, a `load`, or a read of a module variable, as in
`load(@column(slot).back)`, goes to a new local first, so the code computes
it one time, before the two reads. A naked function has no frame for the
local, so such an address there is an error:

```wyst
struct Column {
  back: Option<u64>
}

fn column(slot: u64) -> @Column {
  return bitcast(0x4008_8000 + slot * 16)
}

fn back_of(slot: u64) -> Option<u64> {
  return load(@column(slot).back)
}
```

A `bool` value is one byte, 0 or 1, so an `Option<bool>` has 2 bytes, and
a `load` of it gives `true` for each value byte that is not 0, as a
`bool` field does. The value of a `#[bits]` struct is its backing
integer, so an `Option` of a struct of `u16` has 4 bytes:

```wyst
#[bits]
struct Size: u16 {
  WIDTH:  u8 at 0..=7
  HEIGHT: u8 at 8..=15
}

struct Page {
  secure: Option<bool>
  size: Option<Size>
}

static_assert(size_of(Page) == 6 && field_offset(Page, size) == 2)

fn mark(page: @var Page, secure: bool) {
  store(@page.secure, .Some(secure))
  store(@page.size, .Some({ WIDTH = 80, HEIGHT = 24 }))
}

fn secure(page: @Page) -> bool {
  return load(@page.secure) else { return false }
}

fn width(page: @Page) -> u8 {
  const size = load(@page.size) else { return 0 }
  return size.WIDTH
}
```

Only a constant table holds a `string`, and a constant table gives an
`Option` no value, so memory holds no `Option<string>`:

```wyst fails
struct Entry {
  name: Option<string>
}
```

```text
main.wyst:2:9: error: memory holds no `Option<string>`, because only a constant table holds a `string`, and a constant table gives an `Option` no value
```

### Options of struct values in memory

Memory also holds an `Option` of a plain struct that is a
[struct value](/docs/structs/#struct-values): the tag, in a word of the
alignment of the struct, and then the struct. Thus an `Option` of a
struct of four 8-byte fields has 40 bytes, with the alignment 8. A field
such as `tip: Option<Box>` keeps a box or no box, so no width of 0 has to
stand for "no box":

```wyst
struct Box {
  left: i64
  top: u64
  width: i64
  height: u64
}

struct State {
  count: u16
  tip: Option<Box>
}

static_assert(size_of(Option<Box>) == 40 && field_offset(State, tip) == 8)

const state: u64 = 0x4008_8000
const own: @var State = bitcast(state)

fn show(tip: Box) {
  store(@own.tip, .Some(tip))
}

fn hide() -> u64 {
  const tip = load(@own.tip) else { return 0 }

  store(@own.tip, .None)

  return tip.height
}

fn tip_width() -> i64 {
  match load(@own.tip) {
    .Some(tip) { return tip.width }
    .None { return 0 }
  }
}
```

`load`, `store`, `match`, `else`, and `?` take it as each other `Option`
in memory. `match`, `else`, and `?` test the tag, and load the fields
only for `.Some`, where the code names the value. Each other `load`
loads each field, but it loads and tests a field with a
[limit](/docs/structs/#fields-with-a-limit) only for a tag that is not 0.
Thus a `.None` does not trap on the bytes of that field, and its value
there is 0. `.Some(v)` writes 1 and each field, `.None` writes 0 in each
byte, and a value from a `load`, a call, a local, or a parameter writes
1 and each field for `.Some`, and 0 in each byte for `.None`. `==` and
`!=` do not take an `Option` of a struct value, as
[Compare options](#compare-options) gives.

An `Option` in memory of a struct that is not a value, such as a struct
with an array field, is not implemented now, as a value of that struct
is not:

```wyst fails
struct Name {
  bytes: [16]u8
}

struct Entry {
  name: Option<Name>
}
```

```text
main.wyst:6:16: error: a value of struct `Name` is not implemented now, because field `bytes` is [16]u8: each field of a struct value is a `bool`, an integer, an enum without values, a `#[bits]` struct, or a plain struct with such fields now; use `@Name`
```

An `Option` of an address in memory is one word, the address of `.Some`
or 0 for `.None`, as
[Addresses in memory](/docs/addresses/#addresses-in-memory) shows. Its
`load` is one load, and a module variable can also hold it, with the
first value `.None`. `Option<@var T>` holds a writable address, and
`.Some` of an `@var T` converts to `Option<@T>`. Through a read-only
address, a `load` of `Option<@var T>` gives
`Option<@T>`, as
[Read-only addresses](/docs/addresses/#read-only-addresses) gives.

## Option constants and variables

A module constant of an `Option` is `.None` or `.Some(v)`, where `v` is a
constant of a value type, an enum, a `#[bits]` struct, or a `string`.
Each use gives the tag and the value, as a literal does. A
module constant or variable of an `Option` with no type, such as
`const copy = port` with an `Option` constant `port`, is not implemented
now. Give it the type, as in `const copy: Option<u16> = port`.

A module variable can hold each `Option` that memory holds, other than
an `Option` of a struct value, which is not implemented now, as a module
variable of a plain struct is not. A variable of an `Option` other than
an `Option` of an address has the layout of the `Option` in memory: the
word of the tag, and then the word of the value, or the two words of an
enum with values. Its first value is
`.None` or `.Some` of a constant. A read loads the tag, and the value
where the code reads it, as a `load` does. An assignment writes 1 and
the value for `.Some`, and 0 in each word for `.None`, as a `store`
does:

```wyst
const slots: u64 = 8
const port: Option<u16> = .Some(443)
const banner: Option<string> = .Some("ready\n")

var pending: Option<u64> = .None

fn port_or(other: u16) -> u16 {
  return port else { return other }
}

fn banner_length() -> u64 {
  match banner {
    .Some(text) { return len(text) }
    .None { return 0 }
  }
}

fn note(slot: u64) {
  if slot < slots {
    pending = .Some(slot)
  }
}

fn finish(table: @var [slots]u64) {
  const slot = pending else { return }
  store(@table[slot], 0)
  pending = .None
}
```

The value of `.Some` keeps the proof of each value that the module
writes, as each
[module variable](/docs/index-proofs/#parameters-and-variables) does.
Thus `pending = .Some(slot)` after the test `slot < slots` gives an index
of the table in `finish`. A write that the checker cannot prove is an
error:

```wyst fails
const table: [4]u64 = [1, 2, 3, 4]

var pending: Option<u64> = .Some(0)

fn mark(late: bool) {
  if late {
    pending = .Some(5)
  }
}

fn read() -> u64 {
  const at = pending else { return 0 }
  return load(@table[at])
}
```

```text
main.wyst:7:15: error: the checker cannot prove that this value is less than 4 (the index must be less than 4, but the checker proved no tighter bound than the type allows)
```

A module variable of an `Option` of an address is one word, and its first
value is `.None`, as
[Addresses in memory](/docs/addresses/#addresses-in-memory) gives.

A slice is never a constant, so a module constant of an `Option` of a
slice is an error. A module constant of an `Option` of an address is not
implemented now:

```wyst fails
struct Record {
  value: u64
}

const no_record: Option<@Record> = .None
```

```text
main.wyst:5:18: error: a module constant of an `Option` of an address is not implemented now
```

A module constant of an `Option` of a plain struct is not implemented
now, as a value of an `Option` in a constant table is not.

## Result

`Result<T, E>` is a value of type `T`, or the cause of a failure. `T` is
a type that `Option<T>` takes, other than an enum with values, and `E` is
an enum without values. Its
variants are `.Ok(value)` and `.Err(e)`. A `Result` is the type of a
function result, of a parameter, and of a local `const`. It takes the
registers of an `Option<T>`: the tag, 0 for `Err` and 1 for `Ok`, and then
the value of the variant, so `e` of `.Err(e)` is in the register after
the tag. `else`, `?`, and `match` take a `Result` as they take an
`Option`, and a `Result` is must-use in the same way. `?` returns the
`.Err(e)` of its value, so it needs a function whose result is a
`Result` with the same error type:

```wyst
pub enum Fault: u8 {
  Short = 1
  Version = 2
}

fn length(header: @[]u8) -> Result<u64, Fault> {
  if len(header) < 4 {
    return .Err(.Short)
  }

  if load(@header[0]) != 1 {
    return .Err(.Version)
  }

  return .Ok(len(header))
}

fn empty(header: @[]u8) -> Result<bool, Fault> {
  const count = length(header)?
  return .Ok(count == 4)
}

var versions: u64 = 0

fn take(header: @[]u8) -> u64 {
  match length(header) {
    .Ok(count) { return count }
    .Err(fault) {
      if fault == .Version {
        versions += 1
      }
      return 0
    }
  }
}
```

`?` on a `Result` in a function with an `Option` result, or with a
`Result` of another error type, is an error. `else` and `match` give
another value for `.Err`:

```wyst fails
pub enum Fault: u8 {
  Short = 1
}

fn length(header: @[]u8) -> Result<u64, Fault> {
  if len(header) < 4 {
    return .Err(.Short)
  }
  return .Ok(len(header))
}

fn count(header: @[]u8) -> Option<u64> {
  const n = length(header)?
  return .Some(n)
}
```

```text
main.wyst:13:13: error: function `count` returns Option<u64>, so `?` cannot return the `.Err` of Result<u64, Fault>
```

## Not implemented now

A `Result` in memory, a local `var` and a module variable or constant of
a `Result`, `==` and `!=` on a `Result`, an `Option` of a `Result`, a
`Result` of an `Option`, of a `Result`, of an enum with values, or of a
linear type, a `Result`
parameter of a naked function, and `undo` in a function with a `Result`
result are not implemented now. An `Option` in memory of a plain struct
that is not a value, an `Option` of a plain struct in a module variable
and as a module constant, a module constant of an `Option` of an
address, a module constant or variable of an `Option` with no type, a
value of an `Option` in a constant table, other than `.None` of an
`Option` of an address, are not implemented now.
