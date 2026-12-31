---
title: Index proofs
summary: How the compiler proves each array, slice, and string index before the program runs.
---

Each index of an array must be less than the length of the array. The
compiler proves this at compile time. When it cannot prove an index, the
build stops. There is no bounds check at run time. In a program without a
vector table, and in the code of `.el0`, a proved index costs nothing. Other
code has a short [mask](/docs/code-generation/#masks) at each
index, against a CPU that runs an access before it knows the comparison that
proves it. Each index of a slice must be less than the length of the slice,
and the start and the end of a slice must be in order and in the array or
the slice that it comes from, as [Slices](#slices) gives. Each index of a
`string` must be less than its length, and a slice of a `string` must be
in its bytes, as [Strings](#strings) gives.

The same rule applies to an index of an array of devices, as in
`redistributors[cpu]`. See [Registers and devices](/docs/registers/). When
the amount `k` of `a << k` or `a >> k` is not a constant, the compiler
proves in the same way that `k` is less than the width of `a`. See
[Operators](/docs/operators/#bits).

## Read an index error

An array of four elements has indexes 0 through 3. The guard below lets
`count` be 5, so the last pass can use index 4. The error gives the
exclusive limit of the array and the inclusive upper bound of the index.

```wyst fails
fn clear(table: @var [4]u64, size: @u64) {
  const count = load(size)
  if count > 5 {
    return
  }

  for i in 0 ..< count {
    store(@table[i], 0)
  }
}
```

```text
main.wyst:8:18: error: the index must be less than 4, but the checker proved no tighter bound than index <= 4
```

Change the guard to `if count > 4 { return }`. Then the last index is
at most 3. When the checker has no number for the index, the error says
that it proved no tighter bound than the type allows.

## What the checker knows

The checker knows the highest value of:

- a constant;
- each value of a `uN` with N below 64, such as a parameter, a local
  `var`, a module variable, a field of a struct value, or the result of a
  call, which is at most 2^N - 1, the highest value of its type;
- each such value of an enum without values or of a `#[bits]` struct of
  fewer than 64 bits, which is at most the highest value of its backing
  type;
- `a & b`, which is at most the highest value of `a` or of `b`;
- `widen(x)`, which keeps the proof of `x`;
- a read of a field of `N` bits, which is less than 2^N;
- `truncate(x)` to `uN`, which keeps the proof of `x` and is less than
  2^N;
- the variable `i` of `for i in a ..< n`, which is `h - 1` when the checker
  knows the highest value `h` of `n`, and of `for i in a ..= n`, which is
  `h`;
- an `if` or `match` value, which is the largest of the highest values of
  its blocks, each with the bounds of its block;
- a call, which has the highest value of the result of its function, as
  [Results](#results) gives;
- a load of a `u8`, `u16`, or `u32`, which has only the highest value of
  its type;
- a load of a field with a limit `n`, which is `n - 1`, also with an
  `else` block and for a big-endian field, as
  [Fields with a limit](/docs/structs/#fields-with-a-limit) gives;
- a `const` local, which keeps the proof of its value;
- the operators in [Operators](#operators).

A mask is the simplest proof. For an array of 8, `i & 7` is at most 7:

```wyst
fn clear(table: @var [8]u64, i: u64) {
  store(@table[i & 7], 0)
}
```

A range loop proves its variable:

```wyst
const slots: u64 = 8

fn clear_all(table: @var [slots]u64) {
  for i in 0 ..< slots {
    store(@table[i], 0)
  }
}
```

A field of 2 bits is at most 3, so it proves an index into an array of 4:

```wyst
#[bits]
struct Slot: u8 {
  Way: u2 at 0..=1
}

fn clear(table: @var [4]u64, cursor: @u8) {
  const slot: Slot = bitcast(load(cursor))
  store(@table[slot.Way], 0)
}
```

Hostile code or a device can write the memory, so a load of a `u8`,
`u16`, or `u32` has only the highest value of its type. The load of a
field with a limit is the one exception, because it traps, or, for a
field that is not an `Option`, runs its `else` block, on a value that is
not below the limit. A `u8` from memory
is at most 255:

```wyst
fn mark(table: @var [256]u64, cursor: @u8) {
  store(@table[widen(load(cursor))], 1)
}
```

The load of a field with a limit, also with an `else` block, is at most
the limit less 1:

```wyst
struct Cursor {
  #[below(16)] at: u64
}

fn mark(table: @var [16]u64, cursor: @Cursor) {
  const at = load(@cursor.at) else { return }
  store(@table[at], 1)
}
```

So is the value of `.Some` of an `Option` field with a limit. Here the
`else` block runs for `.None`, and a value that is not below 16 traps:

```wyst
struct Cursor {
  #[below(16)] at: Option<u64>
}

fn mark(table: @var [16]u64, cursor: @Cursor) {
  const at = load(@cursor.at) else { return }
  store(@table[at], 1)
}
```

Each other value of a `u8`, `u16`, or `u32` also has the highest value of
its type. A `u16` parameter is at most 65535, so `offset / 4` is at most
16383:

```wyst
fn word(table: @var [16384]u32, offset: u16) {
  store(@table[widen(offset) / 4], 0)
}
```

An enum of a `u8` is at most 255, also when its highest tag is lower,
because memory can hold each value of the backing type:

```wyst
enum Kind: u8 {
  Empty = 0
  Full = 9
}

struct Entry {
  size: u64
  kind: Kind
}

fn mark(table: @var [256]u64, entry: Entry) {
  store(@table[widen(entry.kind)], 1)
}
```

The highest value of a `u64` proves nothing, so a load of a `u64` has no
highest value, as a `u64` parameter without a condition. A number and the
proof of a parameter both hold: in `&`, in a condition, and at the end of
a range, the checker keeps the lower number and the proof of the
parameter, and either one proves an index. Here the load is at most
2^32 - 1, and the calls prove that `ways` is at most 3. See
[Parameters and variables](#parameters-and-variables).

```wyst
fn mark(table: @var [4]u64, cursor: @u32, ways: u64) {
  store(@table[widen(load(cursor)) & ways], 1)
}

fn mark_all(table: @var [4]u64, cursor: @u32) {
  mark(table, cursor, 3)
}
```

## Operators

These operators give a highest value from the highest values of their
operands:

- `a + b` and `a * b` are at most the sum and the product of the highest
  values of `a` and `b`, when it fits in the type. Else the value can
  wrap, and it has only the highest value of its type;
- `a - b` is at most the highest value of `a` less the lowest value of
  `b`, when the checker proves that `b` is at most `a`. Else the value
  can wrap, and it has only the highest value of its type;
- `x % n` is at most `x`, and it is less than `n` when the lowest value
  of `n` is at least 1, as after `if n == 0 { return }`, because `x % 0`
  is `x`. Thus `x` needs a highest value, or `n` a highest value and the
  lowest value 1;
- `x / n` is at most the highest value of `x` divided by a constant `n`.
  When `n` is not a constant, it can be 1, and `x / 0` is 0, so `x / n` is
  at most the highest value of `x`;
- `x >> k` is at most the highest value of `x` shifted right by a
  constant `k`;
- `a << k` is at most the highest value of `a` shifted left by a constant
  `k`, when no set bit moves out of the type. Else the value can wrap, and
  it has only the highest value of its type;
- `a | b` and `a ^ b` are at most the smallest number of all ones, such as
  7, that is at least the highest values of `a` and `b`.

Thus the bounds of loops prove an index into a grid: `row` is at most 2
and `column` at most 3, so `row * 4 + column` is at most 11:

```wyst
const rows: u64 = 3
const columns: u64 = 4

fn clear(table: @var [12]u64) {
  for row in 0 ..< rows {
    for column in 0 ..< columns {
      store(@table[row * columns + column], 0)
    }
  }
}
```

`a - b` wraps when `b` is more than `a`. The checker proves that `b` is
at most `a` when a condition or a loop gives `b` a bound against the
local `a`, or when the highest value of `b` is at most the lowest value
of `a`, as [Slices](#slices) gives. A false `count == 0` gives `count` the
lowest value 1, so `count - 1` is at most 7:

```wyst
fn last(table: @var [8]u64, count: u64) {
  if count == 0 || count > 8 {
    return
  }

  store(@table[count - 1], 0)
}
```

In the body of `for i in 0 ..< n`, `i` is less than `n`, so `n - i` is at
most the highest value of `n` and at least 1:

```wyst
fn reverse(table: @var [8]u64, count: u64) {
  if count > 8 {
    return
  }

  for i in 0 ..< count {
    store(@table[count - i - 1], 0)
  }
}
```

The [order of two fields](/docs/structs/#order-of-two-fields) of a struct
value is such a proof. Here `window.opened` is at most `window.held`, so
the difference is at most 7:

```wyst
struct Window {
  #[below(8)] held: u64
  #[most(held)] opened: u64
}

fn mark(table: @var [8]u64, at: @Window) {
  const window = load(at)
  store(@table[window.held - window.opened], 1)
}
```

A division that rounds up subtracts from a sum. Here `count` is at most
32, so `count + 8` is at least 8, and `(count + 8 - 1) / 8` is at most 4:

```wyst
fn mark(table: @var [4]u64, count: u64) {
  if count > 32 {
    return
  }

  for i in 0 ..< (count + 8 - 1) / 8 {
    store(@table[i], 1)
  }
}
```

Without a proof of the order, `a - b` has only the highest value of its
type:

```wyst fails
fn clear(table: @var [8]u64, a: u64, b: u64) {
  if a < 8 {
    store(@table[a - b], 0)
  }
}
```

```text
main.wyst:3:20: error: the index must be less than 8, but the checker proved no tighter bound than the type allows
```

`%` proves an index into an array of any length, also when the length is
not a power of two:

```wyst
const slots: u64 = 5

fn clear(table: @var [slots]u64, ticket: u64) {
  store(@table[ticket % slots], 0)
}
```

Except for `%`, each operand needs a highest value that is a number, such
as a constant or a value that a condition bounds. Here the condition gives
`page` the highest value 15, so `page / 4` is at most 3:

```wyst
fn mark(table: @var [4]u64, page: u64) {
  if page < 16 {
    store(@table[page / 4], 1)
  }
}
```

The checker proves the values of a parameter, a module variable, or a
local `var` from the calls, the writes, or the assignments only after it
has checked each body, so they give only the number of their type, such
as 65535 for a `u16`, and a `u64` gives no number:

```wyst fails
fn mark(table: @[4]u64, page: u64) {
  store(@table[page / 4], 1)
}
```

```text
main.wyst:2:21: error: the index must be less than 4, but the checker proved no tighter bound than the type allows
```

## Conditions

The condition of an `if` gives a bound to a parameter, a loop variable, or
a local `x` when it compares `x` with an expression `e`: `x < e`,
`x <= e`, or `x == e`, with `x` on either side, and `!` of a comparison.
The bound holds in the body of the `if`, and the bound of the false
condition holds in its `else` block. The bound of a local `var` holds
until an assignment can change it, as
[Local variables](#local-variables) gives.

```wyst
fn mark(table: @var [4]u64, cursor: @u64) {
  const at = load(cursor)
  if at < 4 {
    store(@table[at], 1)
  }
}
```

A block of an `if` value has the bounds of its condition, and the value
has the largest of the highest values of its blocks, so it can be an
index:

```wyst
fn mark(table: @var [4]u64, cursor: @u64) {
  const at = load(cursor)
  store(@table[if at < 4 { at } else { 0 }], 1)
}
```

For an index of an array, `e` must have a highest value that is a
number, such as a constant or a mask, or `x < e` must be a test against a
parameter or a local `var`, as
[Tests against a parameter](#tests-against-a-parameter) gives. A `u64`
module variable as `e` gives no number. A condition gives no bound to a
module variable. A local `e`, such as a parameter or `len(s)`, also gives
`x` a bound against `e`, which proves an index of a slice, as
[Slices](#slices) gives.

`x` can also be the sum `a + b` of two parameters, loop variables, or
locals. The bound then holds for each `a + b` and `b + a` of the same
type, until an assignment changes `a` or `b`. A sum in another type, such
as `widen(a) + widen(b)` of two `u8` values, wraps at another value, so
the bound of `a + b` is not its bound. Thus a range loop that ends at the
sum proves its variable:

```wyst
fn clear(table: @var [8]u64, first: u64, count: u64) {
  if first + count > 8 { return }

  for i in first ..< first + count {
    store(@table[i], 0)
  }
}
```

The bound is of the value of the sum, so it holds also when `first +
count` wraps: `i` is less than that value.

When the body cannot reach its end, the condition is false after the
`if`. Thus after `if at >= 4 { return }`, `at` is at most 3 until the end
of the block:

```wyst
fn mark(table: @var [4]u64, cursor: @u64) {
  const at = load(cursor)
  if at >= 4 { return }

  store(@table[at], 1)
}
```

A true `a && b` gives the bounds of `a` and of `b`, and a false `a || b`
gives the bounds of the false `a` and of the false `b`. The code computes
`b` only when `a` does not give the value, so the bound of `a` also holds
in `b`:

```wyst
fn mark(table: @var [4]u64, cursor: @u64) {
  const at = load(cursor)
  if at < 4 && load(@table[at]) == 0 {
    store(@table[at], 1)
  }
}
```

A true `a || b` and a false `a && b` give no bound, because either operand
can give the value:

```wyst fails
fn mark(table: @[4]u64, cursor: @u64, all: bool) {
  const at = load(cursor)
  if at < 4 || all {
    store(@table[at], 1)
  }
}
```

```text
main.wyst:4:18: error: the index must be less than 4, but the checker proved no tighter bound than the type allows
```

Without the condition, a load of a `u64` has no highest value:

```wyst fails
fn mark(table: @[4]u64, cursor: @u64) {
  const at = load(cursor)
  store(@table[at], 1)
}
```

```text
main.wyst:3:16: error: the index must be less than 4, but the checker proved no tighter bound than the type allows
```

## match

In an arm of a `match` on a parameter, a loop variable, or a local `x`,
`x` is at most the highest pattern of the arm, as under `if x == p`.
The arm `_` gives no bound:

```wyst
fn mark(table: @var [4]u64, cursor: @u64) {
  const at = load(cursor)
  match at {
    0, 3 {
      store(@table[at], 1)
    }
    _ {}
  }
}
```

## Parameters and variables

An index can also be a parameter, a module variable, or a local `var`.
When the checker has checked each body, it proves each value that the
index can get: each argument of each call of the function, the first
value and each write of the module variable, or the first value and the
value of each assignment of the local `var`, as
[Values of a local variable](#values-of-a-local-variable) gives. A value
that is itself a parameter, a module variable, or a local `var` gets the
same proof. The error names the first argument or value that the checker
cannot prove.

```wyst fails
const slots: u64 = 8

fn clear(table: @var [slots]u64, i: u64) {
  store(@table[i], 0)
}

fn reset(table: @var [slots]u64) {
  for i in 0 ..< slots {
    clear(table, i)
  }

  clear(table, slots)
}
```

```text
main.wyst:12:16: error: the checker cannot prove that this argument is less than 8 (the index must be less than 8, but the checker proved no tighter bound than the type allows)
```

The calls in the loop pass `i`, which is at most 7. The last call passes
8.

A module variable gets its proof from its first value and its writes. A
ring of 4 slots masks each new value:

```wyst
var next: u64 = 0

fn record(table: @var [4]u64) {
  store(@table[next], 1)
  next = (next + 1) & 3
}
```

Without the mask, the checker knows no highest value of the write:

```wyst fails
var next: u64 = 0

fn record(table: @var [4]u64) {
  store(@table[next], 1)
  next = next + 1
}
```

```text
main.wyst:5:15: error: the checker cannot prove that this value is less than 4 (the index must be less than 4, but the checker proved no tighter bound than the type allows)
```

When the end `n` of `for i in a ..< n` is a parameter, a module
variable, or a local `var` of a `uN`, the checker proves in the same way
that `n` is at most the length of the array. For an array of 8, a call
that passes 9 as `n` fails. The message gives both limits. The
argument must be less than 9 and the index must be less than 8.
The same limits apply to a first value, a write or an assignment.
For `for i in a ..= n`, both the argument and the index must be less
than 8.

No code calls the entry or a naked function, so their parameters have no
proof. A parameter of fewer than 64 bits of them, such as a `u8`, is not
implemented now, as [Parameters](/docs/boot-and-exceptions/#parameters)
gives, so a parameter of them that gives an index is a `u64`, which gives
no number. When an index gets its value from such a parameter, the error
is at the index. It gives the length of the array and says that the
checker proved no tighter bound than the type allows.

### Tests against a parameter

After a test `x < n`, where `n` is a parameter or a local `var` of a `uN`,
`x` is less than the highest value that `n` gets in the program. When the
checker has checked each body, it proves each value of `n`: each argument
of each call, or the first value and the value of each assignment. Here
each call gives `count` a value of at most 8, so `at` is at most 7:

```wyst
fn read(table: @[8]u64, count: u64, at: u64) -> u64 {
  if at >= count {
    return 0
  }
  return load(@table[at])
}

fn both(table: @[8]u64, cursor: @u64) -> u64 {
  return read(table, 4, load(cursor)) + read(table, 8, load(cursor))
}
```

An argument `x` has the same proof, and so do the end of a slice of an
array, its start when the end is a constant, a shift amount, a field value
of a `#[bits]` literal, and the value of a field or a parameter with a
limit. The proof is of the values of `x` and `n` at the test. An
assignment of `x` or `n` ends it, as
[Local variables](#local-variables) gives, and a second load or another
local does not have it. After `x <= n`, `x` has no such proof.

One call that gives `count` the value 9 breaks the proof, and the error
names it:

```wyst fails
fn read(table: @[8]u64, count: u64, at: u64) -> u64 {
  if at >= count {
    return 0
  }
  return load(@table[at])
}

fn both(table: @[8]u64, cursor: @u64) -> u64 {
  return read(table, 8, load(cursor)) + read(table, 9, load(cursor))
}
```

```text
main.wyst:9:53: error: the checker cannot prove that this argument is less than 9 (the index must be less than 8, but the checker proved no tighter bound than the type allows)
```

The proof of a value of `n` uses no other test against a parameter or a
local `var`. When a test bounds the value of `n`, compare it with a
constant, as in `if count > 8 { return }`.

## Results

The checker infers the highest value of a function result: the largest
of the highest values of its `return` values, each with the bounds at its
`return`. Each call of the function has that number, so a call can be an
index, an operand of an operator, or an argument. Here the condition
gives the result of `current` the highest value 3, so
`current() * slots + slot` is at most 15:

```wyst
const cpus: u64 = 4
const slots: u64 = 4

#[sysreg]
const MPIDR_EL1: readonly u64 {
  Aff0: u8 at 0..=7
}

fn current() -> u64 {
  const n: u64 = widen(MPIDR_EL1.read().Aff0)
  if n >= cpus { trap() }

  return n
}

fn clear(table: @var [cpus * slots]u64) {
  const first = current() * slots

  for slot in 0 ..< slots {
    store(@table[first + slot], 0)
  }
}
```

Each `return` value needs a highest value that is a number, as an operand
of `+` does. A `u64` module variable, or a `u64` parameter without a
condition, gives no number, so the result of `same` has no highest value:

```wyst fails
fn same(x: u64) -> u64 {
  return x
}

fn mark(table: @[4]u64) {
  store(@table[same(1)], 1)
}
```

```text
main.wyst:6:16: error: the index must be less than 4, but the checker proved no tighter bound than the type allows
```

The checker finds the result of each function after the functions that
it calls. A function that calls itself, also through other functions,
gives its result only the highest value of its type. Thus the result of
`depth`, a `u64`, has no highest value, although each `return` value is
at most 3:

```wyst fails
fn depth(n: u64) -> u64 {
  if n == 0 { return 0 }
  return depth(n - 1) & 3
}

fn mark(table: @[4]u64) {
  store(@table[depth(5)], 1)
}
```

```text
main.wyst:7:16: error: the index must be less than 4, but the checker proved no tighter bound than the type allows
```

The checker infers the lowest value of the length of a slice result in
the same way: the smallest of the lowest values of the lengths of its
`return` values. A `const` local of a call gets it as the lowest value of
its length. Here the two lengths are at least 4 and 6, so `@first[3]` is
correct, and `@first[4]` needs a test:

```wyst
fn head(bytes: @[]u8) -> @[]u8 {
  if len(bytes) < 8 { trap() }

  if load(@bytes[0]) == 0 {
    return @bytes[4 ..]
  }

  return @bytes[..< 6]
}

fn third(bytes: @[]u8) -> u8 {
  const first = head(bytes)
  return load(@first[3])
}
```

A function that calls itself, also through other functions, and
`return v else { ... }` give the length the lowest value 0.

### Bounds after a successful call

A call that gives `.Some` can prove a bound on an unsigned argument.
The checker takes the largest of the bounds at all returns that can
give `.Some`. After `?` or an `else` block, the bound holds for the local
that the call took, until an assignment to it. A new load can give
another value.

Here each group has three slots. The test proves that the group is at
most 3, so the index is less than `(3 + 1) * 3`. This rule needs a
positive constant divisor and a product that fits in a `u64`.

```wyst
fn group(i: u64) -> Option<u64> {
  const g = i / 3
  if g >= 4 { return .None }

  return .Some(g)
}

fn mark(slots: @var [12]u64, i: u64) {
  const g = group(i) else { return }
  store(@slots[i], g)
}
```

## Local variables

A [local array](/docs/constants-and-variables/#local-arrays) `a` of type
`[N]T` has N elements, so an index of `@a[i]` needs the proof that `i` is
less than N, as for each other array.

A local `var` keeps the highest value of its type, so a `u8` `var` is an
index of an array of 256 elements. A condition or an arm of a `match`
gives a `var` a bound, as it gives a `const` local, but an assignment can
change the `var`. Thus a bound of a `var` holds at a use only when no
path from the condition to the use assigns the `var`. The condition of
`for cond {}` runs before each pass, so its bound holds at the start of
the body:

```wyst
fn clear(bytes: @var []u8) {
  var at: u64 = 0
  for at < len(bytes) {
    store(@bytes[at], 0)
    at += 1
  }
}
```

When no `break` ends the loop, the false condition holds after it. Thus
after `for n >= 8 { n -= 8 }`, `n` is at most 7.

An assignment removes each bound of the `var`, of a sum with it, and
against it, so a condition before it does not prove the index after it.
The index then needs each value of the `var`, as
[Values of a local variable](#values-of-a-local-variable) gives, and
`i += 2` can give 8:

```wyst fails
fn mark(table: @var [8]u64, start: u64) {
  var i = start
  if i < 7 {
    i += 2
    store(@table[i], 1)
  }
}
```

```text
main.wyst:4:5: error: the checker cannot prove that this value is less than 8 (the index must be less than 8, but the checker proved no tighter bound than the type allows)
```

After an `if` or a `match`, an integer `var` has no bound from before the
statement when a path through one of its blocks assigns the `var` and
comes to the end of the statement. A path that assigns the `var` and
then returns, breaks, or goes to the next pass does not come to the
uses after the statement:

```wyst
fn sum(bytes: @[]u8) -> u64 {
  var at: u64 = 0
  var total: u64 = 0

  for at < len(bytes) {
    if load(@bytes[at]) == 0 {
      at += 1
      continue
    }

    total += widen(load(@bytes[at]))
    at += 1
  }

  return total
}
```

A pass of a loop can come after a pass that assigns the `var`. Thus in a
loop whose body assigns the `var`, the `var` has no bound from before the
loop, also when the path of that assignment then returns or ends the
loop. This holds in the condition of `for cond {}`, in the body, and
after the loop. Thus the index in this loop needs each value of `i`, and
`i += 1` can give 8:

```wyst fails
fn mark(table: @var [8]u64, start: u64, count: u64) {
  var i = start
  if i >= 8 { return }

  for _ in 0 ..< count {
    store(@table[i], 1)

    if count > 4 {
      i += 1
      break
    }
  }
}
```

```text
main.wyst:9:7: error: the checker cannot prove that this value is less than 8 (the index must be less than 8, but the checker proved no tighter bound than the type allows)
```

An `undo` block runs at a later return, and an assignment before that
return can change a `var`. Thus in the block, a `var` has no bound from
before the block, also when no statement assigns it.

### Values of a local variable

When no bound proves an index that is a local `var` of a `uN`, the
checker proves each value of the `var`, as it proves the values of a
module variable in [Parameters and variables](#parameters-and-variables):
the first value and the value of each assignment must each be less than
the length. The same proof holds for a shift amount, a field value of a
`#[bits]` literal, and the value of a field with a limit. Here `start` is
0 or `at + 1`, so it is at most 32, also in the loop after an
assignment:

```wyst
fn labels(table: @var [33]u64, name: @[]u8) {
  const count = len(name)
  if count > 32 { return }

  var start: u64 = 0

  for at in 0 ..< count {
    if load(@name[at]) == 0x2e {
      store(@table[start], at)
      start = at + 1
    }
  }

  store(@table[start], count)
}
```

The value of `i += 1` reads `i`, and a `u64` `var` with no bound gives no
number, so the value has none. The error names the first value that the
checker cannot prove:

```wyst fails
fn mark(table: @var [8]u64, count: u64) {
  var i: u64 = 0

  for _ in 0 ..< count {
    store(@table[i], 1)
    i += 1
  }
}
```

```text
main.wyst:6:5: error: the checker cannot prove that this value is less than 8 (the index must be less than 8, but the checker proved no tighter bound than the type allows)
```

When a call passes a local `var`, the argument gets the proof of the
values of the `var`, as
[Parameters and variables](#parameters-and-variables) gives.

## Slices

The checker must prove that each index `i` of `@s[i]` is less than
`len(s)`. For a [slice](/docs/addresses/#slices) `@a[x ..< y]`, it must
prove that `x <= y`, and that `y` is at most `N` for an array `[N]T`, or
at most `len(a)` for a slice `a`.

The length of a slice is known only at run time, so the proof is a bound
against a local: a key is less than, or at most, the value of a local,
such as `len(s)`. A key is a parameter, a loop variable, a local, the
length of a slice, or the sum of two of them. The bound holds while the
key and the local are in scope, until an assignment changes a `var` of
them, as [Local variables](#local-variables) gives.

When `n` is such a local, `for i in a ..< n` gives `i < n`, and
`for i in a ..= n` gives `i <= n`. `i` also gets each bound of `n`. Thus
`for i in 0 ..< len(s)` proves `@s[i]`:

```wyst
fn clear(bytes: @var []u8) {
  for i in 0 ..< len(bytes) {
    store(@bytes[i], 0)
  }
}
```

A condition gives a bound as it gives a highest value: `x < e`, `x <= e`,
or `x == e`, with `x` on either side, also after an `if` whose body
cannot reach its end, and with `&&` and `||`, as [Conditions](#conditions)
gives:

```wyst
fn get(bytes: @[]u8, i: u64) -> u8 {
  if i >= len(bytes) { return 0 }
  return load(@bytes[i])
}
```

`x` also gets each bound of `e`. Here `len(from)` is at most `len(to)`, so
`i` is less than `len(to)`:

```wyst
fn copy(from: @[]u8, to: @var []u8) {
  if len(from) > len(to) { trap() }

  for i in 0 ..< len(from) {
    store(@to[i], load(@from[i]))
  }
}
```

In the same way, after `if end > len(s) { trap() }`, the variable of
`for i in start ..< end` is less than `len(s)`. A `const` local keeps the
bounds of its value, and the length of a slice local keeps the bounds of
the length of its value. Thus after `const head = @s[..< end]`,
`len(head)` is at most `len(s)`, and `i < len(head)` also proves `@s[i]`.

When `a` and `b` have equal lengths, `@a[n ..]` and `@b[n ..]` also
have equal lengths for the same start. Use the same constant or the
same local without an assignment between the two uses. Two views
that divide or multiply equal lengths by the same number also have
equal lengths. Here both views drop the last byte if it has no pair.

```wyst
fn pairs(a: @[]u8, b: @var []u8, n: u64) {
  if len(a) != len(b) || n > len(a) { return }

  const source: @[]u16 = bitcast(@a[n ..])
  const target: @var []u16 = bitcast(@b[n ..])

  for i in 0 ..< len(source) {
    store(@target[i], load(@source[i]))
  }
}
```

Two cursors can also [advance together](/docs/addresses/#slices).

A copy of a slice is another slice. For `const other = bytes`,
`i < len(bytes)` does not prove `@other[i]`:

```wyst fails
fn mark(bytes: @[]u8, i: u64) {
  const other = bytes

  if i < len(bytes) {
    store(@other[i], 1)
  }
}
```

```text
main.wyst:5:18: error: the checker cannot prove that the index is less than the length of `other`
```

`x > c`, `x >= c`, or `x == c`, with `x` on either side, gives a local `x`
the lowest value `c + 1` or `c`, where `c` is a constant or a local with
a lowest value. An index or an end with a highest value that is a number
is correct when it is less than, or at most, the lowest value of the
length. Thus after `if len(s) < 4 { trap() }`, `@s[3]` and `@s[4 ..]` are
correct:

```wyst
fn header(bytes: @[]u8) -> u64 {
  if len(bytes) < 4 { trap() }

  const body = @bytes[4 ..]
  return widen(load(@bytes[3])) + len(body)
}
```

`x != 0`, also as the false `x == 0`, gives `x` the lowest value 1, so
after `if len(s) == 0 { return }`, `@s[0]` is correct. Another `x != c`
gives no lowest value:

```wyst
fn first(bytes: @[]u8) -> u8 {
  if len(bytes) == 0 {
    return 0
  }
  return load(@bytes[0])
}
```

The variable of `for i in a ..< n` has the lowest value of `a`. `a + b` is
at least the sum of the lowest values of `a` and `b` when the sum of their
highest values fits in the type, so that it cannot wrap. `a - b` is at
least the lowest value of `a` less the highest value of `b`, when that is
not less than 0, and at least 1 when a condition or a loop gives `b < a`.
Thus the length of `@a[x ..]` of an array of `N` elements is at least `N`
less the highest value of `x`:

```wyst
fn third(table: @[8]u8, from: u64) -> u8 {
  if from > 4 {
    return 0
  }

  const rest = @table[from ..]
  return load(@rest[2])
}
```

A [view](/docs/addresses/#views) `@B` of a slice `s` of `E` needs the
proof of the index `(size_of(B) - 1) / size_of(E)` of `s`, so that `B` is
in the elements. Here `Header` has 8 bytes, so the view needs a proof of
the index 7, and the test proves only 6:

```wyst fails
struct Header {
  kind: u32
  size: u32
}

fn kind(bytes: @[]u8) -> u32 {
  if len(bytes) < 7 {
    return 0
  }

  const header: @Header = bitcast(bytes)
  return load(@header.kind)
}
```

```text
main.wyst:11:35: error: the checker cannot prove that the index 7 is less than the length of `bytes`, so that the view of @Header is in the slice
```

`x >> k`, `x / n`, and `x % n` are at most `x`, so they have each bound
of `x`. The lowest value of `x >> k` and `x / n` is the lowest value of
`x` shifted right by `k`, or divided by `n` when `n` is a constant. Thus
the length of a view `@[]u64` of a `@[]u8`, which is the length of the
bytes shifted right by 3, is at most the length of the bytes. The length
of the view gets a lowest value from a test of the length of the bytes
that comes before the view, not after it:

```wyst
fn second(bytes: @var []u8) -> u64 {
  if len(bytes) < 16 {
    return 0
  }

  const words: @[]u64 = bitcast(bytes)
  for i in 0 ..< len(words) {
    store(@bytes[i], 0)
  }

  return load(@words[1])
}
```

`x <= y` holds when `x` is 0, when `y` is a constant and `x` is at most
`y`, or when `x` has a bound against the local `y`, as after
`if x > y { return }`:

```wyst
fn part(bytes: @[]u8, from: u64, to: u64) -> @[]u8 {
  if to > len(bytes) || from > to { trap() }
  return @bytes[from ..< to]
}
```

`x <= x + N` of a constant `N` holds when the highest value of `x` plus
`N` fits in the type of the sum, so that the sum cannot wrap. The length
of `@a[x ..< x + N]` is `N`, so `@part[3]` needs no test:

```wyst
fn word(table: @[16]u8, from: u64) -> u8 {
  if from > 12 { return 0 }

  const part = @table[from ..< from + 4]
  return load(@part[3])
}
```

Here `from + 4` of a `u8` wraps when `from` is above 251:

```wyst fails
fn word(table: @[300]u8, from: u8) -> u8 {
  const part = @table[from ..< from + 4]
  return load(@part[3])
}
```

```text
main.wyst:2:23: error: the checker cannot prove that the start of the slice is at most its end
```

Two highest values do not put a start and an end in order:

```wyst fails
fn part(table: @[4]u8, from: u64, to: u64) -> @[]u8 {
  if from > 4 || to > 4 { trap() }
  return @table[from ..< to]
}
```

```text
main.wyst:3:17: error: the checker cannot prove that the start of the slice is at most its end
```

## Strings

The checker must prove that each index `i` of `@s[i]`, a byte of the
[`string`](/docs/values/#strings) `s`, is less than `len(s)`, as for an
index of a slice. A string is read-only, so its length does not change, and a bound against `len(s)` or a lowest value of
`len(s)` holds while `s` is in scope:

```wyst
fn count(text: string, letter: u8) -> u64 {
  var found: u64 = 0

  for i in 0 ..< len(text) {
    if load(@text[i]) == letter {
      found += 1
    }
  }

  return found
}

fn kind(text: string) -> u8 {
  if len(text) < 2 {
    return 0
  }
  return load(@text[1])
}
```

A slice `@s[x ..< y]` of the bytes of `s` has the proof of a slice of a
slice: `x` is at most `y`, and `y` is at most `len(s)`, from the same
bounds and lowest values. `@s[x ..]` ends at `len(s)`, so it needs only
`x <= len(s)`:

```wyst
fn rest(text: string, from: u64) -> @[]u8 {
  if from > len(text) {
    return @text[..< 0]
  }
  return @text[from ..]
}
```

The length of `@s[x ..]` is `len(s) - x`, not `len(s)`, so a bound
against `len(s)` does not prove an index of the slice:

```wyst fails
fn second(text: string, i: u64) -> u8 {
  if len(text) < 1 || i >= len(text) {
    return 0
  }

  const tail = @text[1 ..]
  return load(@tail[i])
}
```

```text
main.wyst:7:21: error: the checker cannot prove that the index is less than the length of `tail`
```

The checker gives `x % n` no bound against a local `n` now, so
`x % len(s)` is not an index of `s`, also after
`if len(s) == 0 { return }`. Put the remainder in a `const` local, and test
it:

```wyst
fn pick(text: string, seed: u64) -> u8 {
  const at = seed % len(text)
  if at >= len(text) {
    return 0
  }

  return load(@text[at])
}
```

Where the checker proves that `b` is at most `a`, as
[Operators](#operators) gives, `a - b` is at most `a`, and it has each
bound of `a`, less the lowest value of `b`. Thus it is less than `a` when
the lowest value of `b` is at least 1, and `len(s) - 1` is an index of `s`
after `if len(s) == 0 { return }`:

```wyst
fn last(text: string) -> u8 {
  if len(text) == 0 {
    return 0
  }
  return load(@text[len(text) - 1])
}
```

Here `back` is at least 1 and at most `end`, and `end` is at most
`len(bytes)`, so `end - back` is less than `len(bytes)`:

```wyst
fn before(bytes: @[]u8, end: u64, back: u64) -> u8 {
  if end > len(bytes) || back == 0 || back > end {
    return 0
  }
  return load(@bytes[end - back])
}
```

A difference that can wrap has no bound against a local. Without the test
of the length, `len(text)` can be 0:

```wyst fails
fn last(text: string) -> u8 {
  return load(@text[len(text) - 1])
}
```

```text
main.wyst:2:31: error: the checker cannot prove that the index is less than the length of `text`
```

When the sum of the highest values of `a` and `b` fits in the type,
`a + b` does not wrap, so `a` and `b` are at most a `const` local of the
sum. Here `start` is at most `end`, because the two values are at most
2^32 - 1 and 2^16 - 1:

```wyst
fn part(bytes: @[]u8, at: @u32, count: @u16) -> @[]u8 {
  const start: u64 = widen(load(at))
  const end = start + widen(load(count))
  if end > len(bytes) {
    return @bytes[..< 0]
  }

  return @bytes[start ..< end]
}
```

A sum that can wrap gives no bound. A `u64` parameter has no highest value
but that of its type:

```wyst fails
fn part(bytes: @[]u8, start: u64) -> @[]u8 {
  const end = start + 8
  if end > len(bytes) {
    return @bytes[..< 0]
  }

  return @bytes[start ..< end]
}
```

```text
main.wyst:7:17: error: the checker cannot prove that the start of the slice is at most its end
```

The bytes of a string literal are an array of as many bytes, and
`len` of a literal is a constant. Thus the checker proves an index, a
start, and an end of a literal as for an array, from the
[highest value](#what-the-checker-knows) of each:

```wyst
fn digits(at: u64) -> u8 {
  if at < len("0123456789") {
    return load(@"0123456789"[at])
  }
  return 0
}
```

A loop to the length with `..=` passes the last byte:

```wyst fails
fn sum() -> u64 {
  var total: u64 = 0

  for i in 0 ..= len("vale") {
    total += widen(load(@"vale"[i]))
  }

  return total
}
```

```text
main.wyst:5:33: error: the index must be less than 4, but the checker proved no tighter bound than index <= 4
```
