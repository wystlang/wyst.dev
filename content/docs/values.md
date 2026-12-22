---
title: Values and types
summary: Integers, characters, literals, bool, strings, conversions, and never.
---

## Integers

`u8`, `u16`, `u32`, and `u64` are unsigned integers of 8, 16, 32, and 64
bits. `i8`, `i16`, `i32`, and `i64` are signed integers of 8, 16, 32, and
64 bits in two's complement: an `iN` is from -2^(N-1) to 2^(N-1) - 1.
These are the integer types of values.

A signed integer holds a value that can be less than 0, such as the move
of the pointer from a press, or the move of a mouse in a HID report. It
is the type of a parameter, a local, a constant, a variable, a result,
and a field of a plain struct, as an unsigned integer is. An index, the
amount of a shift, and an address are not signed, and a range loop and a
`match` on a signed integer are not implemented now.

An integer literal is decimal, hexadecimal with `0x`, or binary with `0b`.
`_` can separate the digits:

```wyst
const mask: u8 = 0b1010_0101
const port: u16 = 0xffff
const rate: u32 = 115_200
const uart: u64 = 0x0900_0000
```

The prefixes are lowercase, so `0X10` is an error that gives the prefix
`0x`.

A literal is at least 0. `-` before it gives a value less than 0, as in
`-3`, so a signed constant can be negative:

```wyst
const back: i64 = -3
const least: i8 = -127 - 1
```

The largest literal of an `iN` is 2^(N-1) - 1, so the constant -2^(N-1)
needs an operator, as `least` shows.

## Characters

A character literal is an integer literal of one to eight bytes. The
first byte is the most significant. Each character gives its UTF-8 bytes.
Each escape gives one byte. Use the escapes of a string, with `\'` in
place of `\"`. You can also use a character literal as a `match` pattern.

```wyst
fn kind(key: u8) -> u64 {
  match key {
    'n', '\t' {
      return 1
    }
    'q' {
      return 2
    }
  }
  return 0
}
```

Count bytes after reading the escapes. For example, `'é'` holds the two
UTF-8 bytes `0xc3` and `0xa9`. It fits in `u16`. A leading zero counts
toward the eight bytes, but only the value must fit the type.

```wyst
const accent: u16 = 'é'
const format: u32 = 'BGRA'
const key: u8 = '\0q'

static_assert(accent == 0xc3a9)
static_assert(format == 0x4247_5241)
static_assert(key == 'q')
```

## Literals take their type

A literal has no type of its own. It takes the type that its position
expects, and it must fit in that type:

```wyst fails
const limit: u8 = 256
```

```text
main.wyst:1:19: error: 256 does not fit in u8
```

A literal with no expected type is an error, so a constant of a literal
needs a type:

```wyst fails
fn start() {
  const count = 4
}
```

```text
main.wyst:2:17: error: the type of this integer is not known
```

In an operator, a literal takes the type of the other operand:
`x + 1` has the type of `x`.

A variant, such as `.Some(1)`, also takes the type that its position
expects, such as the result type of `return`. Where no type is expected,
it is an error, also with `?` and as a statement:

```wyst fails
fn start() {
  const frame = .Some(1)
}
```

```text
main.wyst:2:17: error: the type of `.Some` is not known here
```

## Booleans

`bool` has two values, `true` and `false`. `!` gives the other value. A
`bool` is not an integer, so `&`, `|`, `+`, `==`, and `!=` do not take it.
Use the `bool` itself, or `!`.

```wyst
var ready: bool = false

fn toggle() {
  ready = !ready
}
```

```wyst fails
fn done(ready: bool) -> bool {
  return ready == true
}
```

```text
main.wyst:2:16: error: `==` takes only integers, enums, addresses, and `Option` values, found bool
```

In memory, as a [field of a plain struct](/docs/structs/#plain-structs)
or at an address `@bool`, a `bool` is one byte. 0 is `false`, and each
other value is `true`. `load` gives `true` or `false`, and `store` writes
1 or 0:

```wyst
struct Card {
  counting: bool
}

fn stop(card: @var Card) {
  if load(@card.counting) {
    store(@card.counting, false)
  }
}
```

## No implicit conversions

Wyst does not convert a value from one type to another by itself. `widen`
and `truncate` convert a `uN` to the `uN` type that their position
expects, and an `iN` to the `iN` type that their position expects:

- `widen(x)` gives `x` in a type that is at least as wide. For a value
  of an enum, it gives the value of the enum value.
- `truncate(x)` gives the low bits of `x` in a type that is at most as
  wide. The compiler does not check the bits that it removes. For an
  `iN`, the top one of those bits is the sign, so -70000 as an `i32`
  gives -112 as an `i8`, the value of its low byte 0x90.

```wyst
fn low_byte(x: u64) -> u8 {
  const low: u8 = truncate(x)
  return low
}

fn bits(count: u32) -> u64 {
  const total: u64 = widen(count)
  return total * 8
}

fn level(sample: i16) -> i32 {
  return widen(sample) * 2
}
```

A value of the wrong type is an error:

```wyst fails
fn low_byte(x: u64) -> u8 {
  return x
}
```

```text
main.wyst:2:10: error: expected u8, found u64
```

`widen` and `truncate` do not change a `uN` to an `iN`, or the reverse.
`bitcast` gives the `iN` with the bits of the `uN` of the same width, and
the reverse, so a `u8` of 0x80 or more gives an `i8` less than 0. To get
a value less than 0 from `u64` values, give the operands to `bitcast`.
Where the position expects an `iN`, an operand without a type of its own
is the `uN` of the same width, so `bitcast(truncate(x))` is the `i8` of
the low byte of `x`. Here `signed` gives the `i64` of a byte of a HID
report with its sign in bit 7, as the Studio `input` driver does:

```wyst
fn moved(x: u64, press: u64) -> i64 {
  return bitcast(x) - bitcast(press)
}

fn signed(value: u64) -> i64 {
  const byte: i8 = bitcast(truncate(value))
  return widen(byte)
}
```

```wyst fails
fn wide(value: u32) -> i64 {
  return widen(value)
}
```

```text
main.wyst:2:10: error: `widen` cannot make i64 from u32
```

`bitcast` also gives a [`#[bits]` struct](/docs/enums-and-bit-structs/#values)
from an integer of its backing type, or from another `#[bits]` struct of
that backing type, with no code. A position of a `#[bits]` struct type
takes no integer:

```wyst
#[bits]
struct Entry: u64 {
  Valid: bool at 0
}

fn valid(word: u64) -> bool {
  const entry: Entry = bitcast(word)
  return entry.Valid
}
```

```wyst fails
#[bits]
struct Entry: u64 {
  Valid: bool at 0
}

fn entry(word: u64) -> Entry {
  return word
}
```

```text
main.wyst:7:10: error: expected Entry, found u64
```

`bitcast` also gives the address of memory, or of a slice, as a `u64`,
and makes an address from a `u64`, as
[Addresses and memory](/docs/addresses/#bitcast) gives.

## Strings

A string literal is a sequence of bytes. It has no zero byte at its end,
as a C string has. The escapes are `\n`, `\r`, `\t`, `\0`, `\\`, `\"`, and
`\x` with two hexadecimal digits.

A string literal has the type `string`, and so does a parameter, a local
`const`, a result, an `if` or `match` value, a
[module constant](/docs/constants-and-variables/#module-constants), and an
element or a field of a
[constant table](/docs/constants-and-variables/#constant-tables). A
`string` value is one register: the address of its length, which its bytes follow, as
[Code generation](/docs/code-generation/) gives. It is an argument or the
head of a `for` loop. A `for` loop on a `string` visits each byte as a
`u8`:

```wyst
fn checksum(text: string) -> u8 {
  var sum: u8 = 0

  for byte in text {
    sum += byte
  }

  return sum
}

fn greeting(night: bool) -> string {
  return if night { "Good night\n" } else { "Hello\n" }
}

fn check() -> u8 {
  const text = greeting(false)
  return checksum(text)
}
```

`len(s)` gives the length of the `string` `s`, a `u64`, and `@s[i]`
gives the address of its byte `i`, a `@u8`. The compiler must prove that
`i` is less than `len(s)`, as for an index of a slice, which [Index
proofs](/docs/index-proofs/#strings) describes:

```wyst
fn first(text: string) -> u8 {
  if len(text) < 1 {
    return 0
  }
  return load(@text[0])
}
```

`@s[x ..< y]`, `@s[..< y]`, and `@s[x ..]` give a slice `@[]u8` of the
bytes of the `string` `s`, from byte `x` up to, but not including, byte
`y`. `@s[x ..]` ends at `len(s)`. The compiler must prove that `x` is at
most `y` and that `y` is at most `len(s)`, as for a slice of a slice.
Thus text is a slice of bytes, and a function that takes a `@[]u8` takes
the bytes of a string:

```wyst
fn total(bytes: @[]u8) -> u64 {
  var sum: u64 = 0

  for byte in bytes {
    sum += widen(byte)
  }

  return sum
}

fn tail(text: string) -> u64 {
  if len(text) < 1 {
    return 0
  }
  return total(@text[1 ..])
}
```

A `string` that is not a local, a parameter, a constant, or a literal,
such as the `string` of a call, goes to a new local first, so the call
runs one time. The compiler has no bound and no lowest value of the
length of the `string` of a call, so `len(f())` and `@f()[0 ..]` are
correct, and `@f()[0]` and `@f()[1 ..]` need a local and a test of its
length first:

```wyst
fn name(dark: bool) -> string {
  return if dark { "night" } else { "day" }
}

fn name_length(dark: bool) -> u64 {
  return len(name(dark))
}

fn name_bytes(dark: bool) -> @[]u8 {
  return @name(dark)[0 ..]
}
```

`len`, `@s[i]`, and `@s[x ..]` also take a string literal and a `string`
constant, which is its literal. Its bytes are an array of as many bytes, so `len("text")` is the constant 4, also in a
module constant and in `static_assert`, and the compiler proves an index
and a slice of a literal as for an array. Equal literals share one copy
in `.rodata`:

```wyst
const prefix_length: u64 = len("tls13 ")
static_assert(prefix_length == 6)

fn sum(bytes: @[]u8) -> u64 {
  var total: u64 = 0

  for byte in bytes {
    total += widen(byte)
  }

  return total
}

fn version(column: u64, byte: u8) -> bool {
  if column >= len("HTTP/") {
    return false
  }
  return byte == load(@"HTTP/"[column])
}

fn empty() -> u64 {
  return sum(@""[0 ..]) + sum(@"HTTP/"[1 ..< 4])
}
```

An index of a literal past its last byte is an error:

```wyst fails
fn last() -> u8 {
  return load(@"HTTP/"[5])
}
```

```text
main.wyst:2:24: error: the index must be less than 5, but the checker proved no tighter bound than index <= 5
```

A string is read-only data, as a
[constant table](/docs/addresses/#read-only-addresses) is, so `@s[i]` is
a read-only `@u8`, and `@s[x ..]` is a read-only `@[]u8`. A `store`
through them is an error, and a function that takes `@var u8` or
`@var []u8` cannot take them:

```wyst fails
fn shout(text: string) {
  if len(text) < 1 {
    return
  }

  store(@text[0], 'A')
}
```

```text
main.wyst:6:9: error: `store` writes only through an `@var` address, and this is @u8
```

`bitcast` takes no `string`: it gives no integer and no address of
read-only data, so the bytes of a string come only from `@s[i]` and
`@s[x ..]`, which are read-only:

```wyst fails
fn address(text: string) -> u64 {
  return bitcast(text)
}
```

```text
main.wyst:2:10: error: a `string` is read-only data, so `bitcast` gives no integer and no address of it; `@s[x ..]` gives the bytes of a `string` local, parameter, constant, or literal `s` as a `@[]u8`
```

`bitcast` of a slice of a string to a `u64` is also an error, as for each
read-only address, as
[Read-only addresses](/docs/addresses/#read-only-addresses) gives.

An `Option<string>` holds a `string` or no value, as
[Options of structs and slices](/docs/options/#options-of-structs-and-slices)
shows, and a local `var` can hold it. A local `var` that holds a `string`
that is not in an `Option` is not implemented now. Only a constant table
holds a `string` in memory, so a module variable, a field of a struct that
is not the type of a constant table, and an address of memory that holds
a `string`, such as `@string`, are errors, also of an `Option<string>`.
`string` takes no type arguments, so `string<u8>` is an error too:

```wyst fails
fn greet() {
  var text = "hello\n"
}
```

```text
main.wyst:2:14: error: a local `var` that holds string is not implemented now
```

## Discarding a value

`_` discards a value, and it is never a name. A parameter or a loop
variable `_` gets no name, so a read of `_` is an error:

```wyst fails
fn second(_: u64, b: u64) -> u64 {
  return _
}
```

```text
main.wyst:2:10: error: `_` discards a value, so it cannot be read
```

`_ = value` computes a value and keeps nothing. A declaration, an import,
and a local cannot be `_`. [Locals](/docs/constants-and-variables/#locals)
and [Functions](/docs/functions/#declaring-a-function) give the uses of
`_`.

## never

`never` is the type of a function that does not return, such as a function
that loops forever or stops the machine. See [Functions](/docs/functions/).

## Bit field types

A bit field of a register or of a `#[bits]` struct can also have the type
`uN`, an unsigned value of N bits with N from 1 to 64, or an enum. When N
is not 8, 16, 32, or 64, `uN` is only for bit fields, so a parameter, a
local, a constant, a variable, a result, and a type argument cannot have
it:

```wyst fails
fn bit(core: u64) -> u4 {
  return 1
}
```

```text
main.wyst:1:22: error: `u4` is only the type of a bit field
```

An enum is also the type of a module constant, a parameter, a local, a
result, and a field of a plain struct. See
[Enums and bit structs](/docs/enums-and-bit-structs/#enum-values).

A read of a `uN` field gives a `uN` value, and a read of an enum field
gives a value of the enum. An operator, a comparison, and `widen` take a
`uN` value. When N is not 8, 16, 32, or 64, a local cannot hold the
value:

```wyst fails
#[bits]
struct Entry: u64 {
  Low: u5 at 0..=4
}

fn low(slot: @u64) {
  const entry: Entry = bitcast(load(slot))
  const low = entry.Low
}
```

```text
main.wyst:8:15: error: a local cannot hold u5; `widen` gives a wider value
```

Use `widen`:

```wyst
#[bits]
struct Entry: u64 {
  Low: u5 at 0..=4
}

fn low(slot: @u64) -> u8 {
  const entry: Entry = bitcast(load(slot))
  const low: u8 = widen(entry.Low)
  return low
}
```
