---
title: Control flow
summary: if, match, their values, the five forms of for, break and continue, return, and undo.
---

## if

`if cond {}` runs its body when `cond`, a `bool`, is true. The condition
needs no parentheses.

`if cond {} else {}` runs the `else` block when `cond` is false. `else if`
starts the next `if` of a chain, so the chain runs the first block whose
condition is true, or the last `else` block:

```wyst
fn digits(x: u64) -> u64 {
  if x < 10 {
    return 1
  } else if x < 100 {
    return 2
  } else {
    return 3
  }
}
```

When the body and the `else` block cannot reach their ends, the `if` cannot
either. Thus a function with a result can end with it, and a statement
after it is an error.

A condition can join `bool` values with `&&` and `||`, as
[Operators](/docs/operators/#logical-operators) shows:

```wyst
fn inside(x: u64, low: u64, high: u64) -> bool {
  if low <= x && x < high {
    return true
  }
  return false
}
```

`else` after an `Option` value takes the value of `.Some`, as
[Optional values](/docs/options/#unwrap-with-else) shows. A path that
leaves an `Option` local must read it, as
[Optional values](/docs/options/#must-use) shows.

A body with one statement can stay on one line:

```wyst
fn check(count: u64) {
  if count > 4 { trap() }
}
```

## match

`match value {}` runs the arm that has a pattern equal to `value`, an
integer or a value of an enum. A pattern is an integer, a variant `.V` of
the enum, or a constant of the module, of the type of `value`. An arm can
have more patterns, with `,` between them. `_` matches each other value,
so it is the only pattern of the last arm:

```wyst
const wait: u16 = 4
const send: u16 = 11

fn cost(call: u16) -> u64 {
  match call {
    0, 1 { return 1 }
    wait { return 2 }
    send { return 3 }
    _ { return 0 }
  }
}
```

Without `_`, no arm runs for a value that no pattern gives. When the
`match` has `_` and no arm can reach its end, the `match` cannot either.
Thus a function with a result can end with it, as `cost` does, and a
statement after it is an error. The code computes `value` one time, so a
`match` on a register read reads the register one time.

A `match` on an `Option` has the patterns `.Some(v)`, `.None`, and `_`.
`.Some(v)` gives the value of `Some` to the new local `v`:

```wyst
fn pick(x: u8) -> Option<u8> {
  if x > 4 {
    return .Some(x)
  }
  return .None
}

fn size(x: u8) -> u8 {
  match pick(x) {
    .Some(v) { return v }
    .None { return 0 }
  }
}
```

[Optional values](/docs/options/#match) gives the rules. A `match` on a
`Result` has the patterns `.Ok(v)`, `.Err(e)`, and `_` in the same way.
`.Err(e)` gives the value of `Err`, an enum without values, to the new
local `e`, and `.Err(_)` gives it to no local:

```wyst
pub enum Fault: u8 {
  Short = 1
}

fn parse(x: u8) -> Result<u8, Fault> {
  if x < 4 {
    return .Err(.Short)
  }
  return .Ok(x - 4)
}

fn rest(x: u8) -> u8 {
  match parse(x) {
    .Ok(v) { return v }
    .Err(_) { return 0 }
  }
}
```

[Result](/docs/options/#result) gives the rules. An arm of a `match` on an
`Option` or a `Result` can have two patterns, as in `.Some(_), .None`,
and then no pattern of the arm gives a local.

On an enum, the patterns are its variants. A value of an enum can have a
tag that no variant has, so `_` also takes each such value, as
[Enum values](/docs/enums-and-bit-structs/#enum-values) shows:

```wyst
enum Call: u16 {
  Wait = 4
  Send = 11
}

fn cost(call: Call) -> u64 {
  match call {
    .Wait { return 2 }
    .Send { return 3 }
    _ { return 0 }
  }
}
```

On an [enum with values](/docs/enums-and-bit-structs/#enums-with-values),
`.V(v)` gives the value of variant `V` to the new local `v`, or to no
local with `.V(_)`, and `.V` takes a variant without a value. An arm
with two or more patterns gives the same local in each pattern, or no
local:

```wyst
enum Control: u8 {
  None = 0
  Open = 1
  Row(u64) = 5
}

fn lit_row(control: Control) -> u64 {
  return match control {
    .Row(row) { row + 1 }
    .None, .Open { 0 }
    _ { 0 }
  }
}
```

In an arm, a parameter or a local `value` is at most the highest pattern
of the arm, so it can index an array, as
[Index proofs](/docs/index-proofs/#match) shows:

```wyst
fn charge(costs: @[4]u64, call: u64) -> u64 {
  match call {
    0, 3 { return load(@costs[call]) }
    _ { return 0 }
  }
}
```

A value cannot be two patterns of the `match`, also in one arm:

```wyst fails
fn size(x: u8) -> u8 {
  match x {
    1, 2 { return 1 }
    2 { return 2 }
    _ { return 0 }
  }
}
```

```text
main.wyst:4:5: error: the value 2 is already a pattern of this `match`
```

## if and match values

`if` and `match` can also give a value. The last statement of each block
gives the value, and each block gives a value of one type:

```wyst
fn least(a: u64, b: u64) -> u64 {
  return if a < b { a } else { b }
}
```

The value can be the value of `const`, `var`, an assignment, and
`return`, an operand, and an argument. A statement that starts with `if`
or `match` is a statement, not a value. When the position of the value
expects a type, each block takes that type. Else the first block with a
value gives the type, so a literal there needs a type, as for
`const x = 1`:

```wyst
fn scroll(up: bool, by: u64) -> u64 {
  const step: u64 = if up { 1 } else { 2 }
  return by * step
}
```

An `if` value has an `else` block:

```wyst fails
fn pick(up: bool) -> u64 {
  return if up { 1 }
}
```

```text
main.wyst:2:10: error: an `if` value needs an `else` block
```

A `match` value has an arm for each value: `_`, or an arm for each variant
of its enum. Without `_`, a value of the enum that no variant has traps,
as `trap()` does. A block can have statements before its value, and a
block can end with a call to a `never` function in place of a value:

```wyst
enum Call: u16 {
  Wait = 4
  Send = 11
  Stop = 12
}

fn cost(call: Call, size: u64) -> u64 {
  return match call {
    .Wait { 2 }
    .Send {
      const words = (size + 7) / 8
      3 + words
    }
    .Stop { trap() }
  }
}
```

A `match` value without `_` and without an arm for each variant is an
error:

```wyst fails
enum Call: u16 {
  Wait = 4
  Send = 11
}

fn cost(call: Call) -> u64 {
  return match call { .Wait { 2 } }
}
```

```text
main.wyst:7:10: error: this `match` value has no arm for `.Send`, and no `_`
```

The highest value of an `if` or `match` value is the largest of those of
its blocks, so the value can be an index, as
[Index proofs](/docs/index-proofs/#conditions) shows.

The value can also be an `Option`, as
[Optional values](/docs/options/#option-values) shows, a
[`Result`](/docs/options/#result), or an enum with values. Such a value
takes two or more registers, as the result of a call does, and a variant
takes its type from the position:

```wyst
enum Shape: u8 {
  Empty = 0
  Dot(u8) = 1
  Line(u64) = 2
}

fn shape(length: u64) -> Shape {
  return match length {
    0 { .Empty }
    1 { .Dot(1) }
    _ { .Line(length) }
  }
}
```

An `if` value can also be a [slice](/docs/addresses/#slices), in two
registers in the same way. It is `@var []T` only when each block gives an
`@var []T`, so a block of a string literal makes it read-only:

```wyst
fn greeting(night: bool, name: @[]u8) -> @[]u8 {
  return if night { @"Good night"[0 ..] } else { name }
}
```

A `match` value of a slice is not implemented now:

```wyst fails
fn word(n: u64) -> @[]u8 {
  return match n {
    0 { @"zero"[0 ..] }
    _ { @"many"[0 ..] }
  }
}
```

```text
main.wyst:2:10: error: a `match` value of @[]u8 is not implemented now
```

## for

`for` is the one loop. The compiler implements five forms of it now.

`for {}` runs its body until a `break` or a `return` leaves the loop. A
`for {}` without a `break` does not end, so a statement after it is an
error, and a function with a result can end with it, as
[Functions](/docs/functions/#results) shows:

```wyst
fn idle() -> never {
  for {
    asm {
      wfi
    }
  }
}
```

The checker does not read `for true {}` as a loop that does not end, so
`for true {}` cannot end a function with a result.

`for cond {}` runs its body while `cond` is true. It tests `cond` before
each pass:

```wyst
fn count_to(limit: u64) -> u64 {
  var count: u64 = 0
  for count < limit {
    count += 1
  }

  return count
}
```

A loop with an empty body waits for a condition, such as a device bit:
`for uart.FR.read().BUSY {}`.

`for i in a ..< b {}` runs its body one time for each value from `a` up
to, but not including, `b`. `a` and `b` have one type, `u8`, `u16`, `u32`,
or `u64`, which is the type of `i`. A literal bound takes the type of the
other bound, so one bound must have a type: `0 ..< count` is correct, and
`0 ..< 4` is an error. The loop computes `b` one time, before the first
pass. An empty range runs no pass.

```wyst
fn add_range(first: u64, end: u64) -> u64 {
  var sum: u64 = 0

  for i in first ..< end {
    sum += i
  }

  return sum
}
```

`for i in a ..= b {}` also runs its body for `b`. It ends also when `b` is
the highest value of the type, such as 0xff for `u8`. When `a` is above
`b`, the loop runs no pass.

```wyst
fn add_through(first: u64, last: u64) -> u64 {
  var sum: u64 = 0

  for i in first ..= last {
    sum += i
  }

  return sum
}
```

`for byte in text {}` runs its body one time for each byte of `text`, a
`string` value, as [Values and types](/docs/values/#strings) shows.

`for x in s {}` runs its body one time for each element of `s`, a
[slice](/docs/addresses/#slices) or the address of an array, in order.
Each pass loads its element in `x`, which has the type of the element.
The loop computes `s` one time, before the first pass:

```wyst
fn sum(values: @[]u32) -> u64 {
  var total: u64 = 0

  for value in values {
    total += widen(value)
  }

  return total
}

fn sum_table(table: @[4]u32) -> u64 {
  var total: u64 = 0

  for value in table {
    total += widen(value)
  }

  return total
}
```

The element is a `bool`, an integer, an enum without values, a
`#[bits]` struct, an address, or a `string`, which one load gives. A
`for` over a slice or an array of another type, such as a plain struct,
an enum with values, or an `Option`, is not implemented now.
`for i in 0 ..< len(s)` and `@s[i]` give the address of each element. An
array of no elements gives no pass, so its loop needs no proof of an
index.

## break and continue

`break` leaves the innermost loop, and the statement after that loop runs
next. `continue` ends the pass of the innermost loop: a loop with a
condition tests it again, and a range loop, a string loop, or a loop over
elements goes to its next value.

```wyst
fn add_odd(limit: u64) -> u64 {
  var total: u64 = 0

  for i in 0 ..< limit {
    if (i & 1) == 0 { continue }
    if total > 1000 { break }

    total += i
  }

  return total
}
```

`break` and `continue` act only on a loop of their own function. Thus each
one is an error outside a loop, also in a function that a loop calls. A
statement after `break` or `continue` is an error.

## return

`return` ends the function. In a function with a value, `Option`, or
`Result` result, `return` takes a value of that type, also an `Option` or
`Result` local or parameter. In a function without a result, `return`
has no value. A function that returns `never` cannot use `return`. A
statement after `return` is an error.

`return value else { ... }` returns the value of `.Some` of an `Option`,
and runs the `else` block for `.None`, as
[Optional values](/docs/options/#unwrap-with-else) shows.

When `value` is `.None`, `value?` also returns `.None`, as
[Optional values](/docs/options/#the-operator) shows, and when `value`
is the `Result` `.Err(e)`, `value?` returns `.Err(e)`, as
[Result](/docs/options/#result) shows.

A return of `.None` first runs each
[`undo`](/docs/options/#undo) block in scope, from the last to the first.
A `?` and a return of an `Option` value that is `.None`, such as
`return start(b)` below, are also returns of `.None`. A return of
`.Some` runs no block:

```wyst
// The number of devices that `start` started.
var started: u64 = 0

fn start(device: u64) -> Option<u64> {
  if device == 0 {
    return .None
  }

  started += 1

  return .Some(device)
}

fn stop(device: u64) {
  started -= 1
}

// Starts two devices, or none.
fn both(a: u64, b: u64) -> Option<u64> {
  const first = start(a)? undo { stop(first) }
  return start(b)
}
```

An `undo` block cannot exit, so it has no `return`, `break`, `continue`,
or `?`.

## Not implemented now

The grammar also has these forms. The compiler does not implement them
now:

- `match` on a value that is not an integer, an enum, an `Option`, or a
  `Result`, and a pattern in `.V(p)` other than a new local or `_`;
- labels (`name:`) and `goto`;
- `for x in s` over a slice or an array of a type other than a `bool`,
  an integer, an enum without values, a `#[bits]` struct, an address, or
  a `string`;
- a `match` value of a slice, also in a block of an `if` value.
