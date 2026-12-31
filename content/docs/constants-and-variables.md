---
title: Constants and variables
summary: Module constants, constant tables, static_assert, module variables, and locals.
---

## Module constants

`const name: T = value` declares a constant of the module. The compiler
computes its value, so the value is a constant: a literal, `true` or
`false`, a constant before it in the module, a `pub` constant of a module
that the file imports, `size_of(T)`, `field_offset(T, f)`, `widen` or
`truncate` of a constant, or an operator on constants. A
[`#[bits]` struct](/docs/enums-and-bit-structs/#literals) literal and a
field read `x.F` of a constant `x` are also constants. A constant can
also have an [enum type](/docs/enums-and-bit-structs/#enum-constants),
with a value such as `.40Bits`, or `.Row(4)` of an
[enum with values](/docs/enums-and-bit-structs/#enums-with-values). The
type is optional when the value has a
type:

```wyst
const page_size: u64 = 16384
const page_shift: u64 = 14
const pages: u64 = 64
const heap_size = pages * page_size
```

A constant comes after the constants that its value uses:

```wyst fails
const heap_size: u64 = pages * 16384
const pages: u64 = 64
```

```text
main.wyst:1:24: error: `pages` is used before its declaration
```

A constant that wraps is an error, as a literal that does not fit is. See
[Operators](/docs/operators/).

A constant can also be an address, when its value is `bitcast` of a
`u64` constant. Each use gives the address, as
[Address constants](/docs/addresses/#address-constants) gives:

```wyst
struct Counter {
  ticks: u64
}

const counter: u64 = 0x0100_8000
const own: @var Counter = bitcast(counter)

fn tick() {
  store(@own.ticks, load(@own.ticks) + 1)
}
```

A constant can also be a [`string`](/docs/values/#strings). Its value is
a string literal, a `string` constant, or the bytes of a file, as
[Files of data](#files-of-data) gives, and each use of its name is a use
of the literal, so `len(name)` is a constant, and the compiler proves
`@name[i]` as for the literal. A `string` constant that only `len` takes
is not in the image, as a literal that only `len` takes is not:

```wyst
const longest: string = "transfer-encoding"
const name_limit: u64 = len(longest)

fn first() -> u8 {
  return load(@longest[0])
}
```

A constant can also be an `Option`: `.None`, or `.Some(v)` with a
constant `v` of a value type, an enum, a `#[bits]` struct, or a `string`,
as
[Option constants and variables](/docs/options/#option-constants-and-variables)
gives:

```wyst
const port: Option<u16> = .Some(443)

fn port_or(other: u16) -> u16 {
  return port else { return other }
}
```

## Constant tables

A module constant of an array type `[N]T` or of a plain struct type is a
constant table: read-only data, such as a table of colors. Its value is
an array literal of N elements, or `[]`, which gives 0 in each element,
or a struct literal, and a table of `[N]u8` can also hold the bytes of a
file, as [Files of data](#files-of-data) gives. An element or a field of an array
type takes an array literal, and one of a plain struct type takes a
struct literal. Each other value is a constant of its type.
A field that the literal does not name is 0, and so is each byte of
padding. A `#[bits]` value that the compiler computes gives each fixed
field its fixed value, so the literal names each field in which 0 gives
a fixed field another value, as in `flags = {}`, and in each element of
`[]`. The same holds for an
[enum with values](/docs/enums-and-bit-structs/#enums-with-values) when
zeros are no variant of it:

```wyst
struct Palette {
  bar: u32
  text: u32
  favicons: [3]u32
  lit: u8
}

const light: Palette = { bar = 0x00f8_f9fc, favicons = [0x002f_5fe0, 0x00b9_5918, 0x001a_835a], lit = 179 }
const steps: [4]u16 = [0, 0x1018, 0x204f, 0x308a]

fn favicon(sum: u64) -> u32 {
  return load(@light.favicons[sum % 3])
}

fn step(i: u64) -> u16 {
  if i >= 4 {
    return 0
  }
  return load(@steps[i])
}
```

`@name` gives the address of the table, a read-only address, and
`@m.name` of a `pub` table of an imported module, so `load` reads it, and
`store` through it is an error, as
[Read-only addresses](/docs/addresses/#read-only-addresses) gives. The
name alone is not a value:

```wyst fails
const steps: [2]u16 = [0, 0x1018]

fn first() -> u16 {
  return steps[0]
}
```

```text
main.wyst:4:10: error: `steps` is a constant table, not a value; `@steps` gives its address, and `load(@steps[i])` reads an element
```

The literal has the length of the array:

```wyst fails
const steps: [4]u16 = [0, 0x1018, 0x204f]
```

```text
main.wyst:1:23: error: expected 4 elements, found 3
```

An array literal has no type of its own, so it is only the value of a
constant table, where the table needs its type, of `store` at an array,
as [load and store](/docs/addresses/#load-and-store) gives, and of an
array field in a [literal of `store`](/docs/structs/#struct-literals). A table is in the
section `.rodata`, or in [`.rodata_el0`](/docs/layout-files/#constants-of-el0)
for the code of `.el0`, after the strings. A table with a value has at most
65536 bytes now, and a table of a file, as [Files of data](#files-of-data)
gives, has no such limit:

```wyst fails
const pages: [65537]u8 = []
```

```text
main.wyst:1:14: error: a constant table with a value of more than 65536 bytes is not implemented now, and `pages` has 65537
```

The image holds a table only when reached code uses it, as
[What the build makes](/docs/compiler/#what-the-build-makes) gives, but
the compiler checks each table.

An element or a field of a table can be a `string`. Its value is a string
literal or a `string` constant, the table holds the address of the
string, and `load` of the element or of the field gives the `string`:

```wyst
struct Field {
  name: string
  code: u8
}

const scales: [3]string = ["one", "three halves", "two"]
const field_count: u64 = 2
const fields: [field_count]Field = [{ name = "content-length", code = 1 }, { name = "location", code = 2 }]

fn scale_name(index: u64) -> string {
  if index >= 3 {
    return "none"
  }
  return load(@scales[index])
}

fn name_length(i: u64) -> u64 {
  if i >= field_count {
    return 0
  }

  const name = load(@fields[i].name)
  return len(name)
}
```

Only a constant table holds a `string` in memory, so each `string` that
a `load` gives is one that the compiler wrote. Thus a struct that holds a
`string` is only the type of a constant table, no address type has a
target that holds a `string`, and a module variable cannot hold one. 0
is the address of no string, so the literal names each field that holds
a `string`, and `[]` of an array that holds a `string` is an error:

```wyst fails
struct Field {
  name: string
  code: u8
}

const fields: [2]Field = [{ name = "content-length", code = 1 }, { code = 2 }]
```

```text
main.wyst:6:66: error: the literal does not name field `name`, which holds a `string`, so it would be 0, which is the address of no string
```

An address in a constant table is `bitcast` of a `u64` constant, or the
start of a section of the layout, as
[Section addresses](/docs/layout-files/#section-addresses) gives.

## Files of data

`#[file("path")]` before a `string` constant or a constant table of type
`[N]u8` gives the bytes of a file as the value, so the constant has no
value of its own. The path is a string literal of UTF-8 text, relative
to the directory of the file of the module, so an absolute path is an
error. Each name of the path must be equal to the name of the directory
or file, also in case, as for an [import](/docs/compiler/#module-paths).
The canonical path of the file, which follows each link, must be below
the root, the directory of the file that `wync build` takes. A table
needs a file of N bytes, also of more than the 65536 bytes of a table
with a value. The build reads the file also when no reached
code uses the constant, but then the image does not hold its bytes. The
file is an input of the build, so the same sources, files, and layout
give the same image. Thus large data, such as the masks of a font, is a
file and not the escapes of a string literal.

The file `data/greeting.txt` holds one line:

```text data/greeting.txt
Hello from a file
```

```wyst
#[file("data/greeting.txt")]
const greeting: string

#[file("data/greeting.txt")]
const greeting_bytes: [18]u8

static_assert(len(greeting) == 18)

fn last() -> u8 {
  return load(@greeting_bytes[17])
}
```

A file of another length is an error:

```wyst fails
#[file("data/greeting.txt")]
const greeting_bytes: [16]u8
```

```text
main.wyst:2:23: error: the file of `greeting_bytes` has 18 bytes, not 16
```

A name of the path in another case is an error, also on a file system
that ignores case, such as the default file system of macOS:

```wyst fails
#[file("data/Greeting.txt")]
const greeting: string
```

```text
main.wyst:1:8: error: no file `data/Greeting.txt`
```

An absolute path is an error:

```wyst fails
#[file("/data/greeting.txt")]
const greeting: string
```

```text
main.wyst:1:8: error: `file` takes one relative path as a string literal, such as `#[file("masks.bin")]`
```

## Shared constants

`pub const` exports a constant. In a file that imports module `m`,
`m.name` gives its value. It is a constant, so it can be the length of an
array or the mask of an index. Thus one module declares a fact, and the
other modules read it.

```wyst platform/cpus.wyst
pub const count: u64 = 4
```

```wyst
import platform.cpus

fn clear(stacks: @var [cpus.count]u64, cpu: u64) {
  store(@stacks[cpu & (cpus.count - 1)], 0)
}
```

Two modules can import each other. When a value of module `a` uses a
constant or a struct of module `b`, the compiler computes the values of
`b` up to that item at that point, if it did not compute them before. A
value of `b` up to that item can then use only the constants and structs
of `a` above that value of `a`. Thus put such a constant of `a` above the
value that uses `b`. The values of `b` below that item come later, so
they can also use the items of `a` below the value. Here the length of
`colors` is `site.samples`, and `site.Column`, below `samples`, holds a
`Shade`, which is below `colors`:

```wyst ui/site.wyst
import main

pub const samples: u64 = 3

pub struct Column {
  sample: u64
  shade: main.Shade
}
```

```wyst
import ui.site

const colors: [site.samples]u32 = [0x00fd_e3d3, 0x00d4_efdc, 0x00f8_ebbf]

pub struct Shade {
  color: u32
}

fn paint(column: @var site.Column) {
  const sample = load(@column.sample)
  if sample < site.samples {
    store(@column.shade.color, load(@colors[sample]))
  }
}
```

## static_assert

`static_assert(cond)` is an item of a module. It checks a `bool` constant,
and a false condition is an error. It declares no name and makes no code.
Thus a module states a fact next to the declarations that it depends on.
The condition follows the rules of a constant value, so the item comes
after the declarations that it uses:

```wyst
const page_size: u64 = 16384
const page_shift: u64 = 14

static_assert(1 << page_shift == page_size)
```

`static_assert` is not a statement: a function body cannot have it.

## Module variables

`var name: T = value` declares a variable of the module. Its initial value
follows the rules of a constant value. Only the functions of its module can
read it or change it. `pub var` gives the variable a
[global ELF symbol](/docs/compiler/#symbols). Other modules still cannot
read it.

```wyst
var ticks: u64 = 0
var running: bool = true

pub fn tick() {
  ticks += 1
}

pub fn stop() {
  running = false
}
```

`name = value` and the compound assignments, such as `name += value` and
`name |= value`, change a module variable or a [local `var`](#locals).
[Operators](/docs/operators/#assignment) gives their rules.

A module variable can also have an
[enum type](/docs/enums-and-bit-structs/#enum-values), also with values,
or the type of a [`#[bits]` struct](/docs/enums-and-bit-structs/). It
takes the width of the backing type, and an enum with values takes a word
for its tag and a word for its value, as in memory:

```wyst
enum Target: u8 {
  None = 0
  Row(u64) = 1
}

#[bits]
struct Marks: u8 {
  SAVED: bool at 0
  SHOWN: bool at 1
}

var pressed: Target = .None
var marks: Marks = { SAVED = true }

pub fn press(row: u64) {
  pressed = .Row(row)
  marks = { SAVED = marks.SAVED, SHOWN = true }
}

pub fn shown(row: u64) -> bool {
  return marks.SHOWN && pressed == .Row(row)
}
```

A module variable can also hold an address `@T`, where `T` is `u8` to
`u64`, `i8` to `i64`, or a plain struct. Its initial value is `bitcast`
of a `u64` constant, as for an
[address constant](/docs/addresses/#address-constants). Each read gives
the address, and an assignment gives it another one, as
[Addresses in memory](/docs/addresses/#addresses-in-memory) gives:

```wyst
struct Queue {
  first: u64
  last: u64
}

const unset: u64 = 0

var queue: @Queue = bitcast(unset)

pub fn init(frame: u64) {
  queue = bitcast(frame)
}

pub fn first() -> u64 {
  return load(@queue.first)
}
```

The initial value is only `bitcast` of a `u64` constant now:

```wyst fails
var saved: @u64 = 0
```

```text
main.wyst:1:19: error: the value of an address variable is only `bitcast` of a `u64` constant
```

A module variable can also hold an `Option` of such an address, for a
link that can be empty. Its initial value is `.None`, and a read of it
is as a [`load`](/docs/addresses/#addresses-in-memory): `match`, `else`,
`?`, and `return` take it. An assignment gives it `.Some` of an address,
or `.None`:

```wyst
struct Queue {
  first: u64
  last: u64
}

var waiting: Option<@Queue> = .None

pub fn wait(queue: @Queue) {
  waiting = .Some(queue)
}

pub fn first() -> u64 {
  const queue = waiting else { return 0 }
  return load(@queue.first)
}
```

The initial value of a variable of an `Option` of an address is `.None`.
Another value is an error:

```wyst fails
struct Queue {
  first: u64
}

const unset: u64 = 0x4100_0000

var waiting: Option<@Queue> = .Some(bitcast(unset))
```

```text
main.wyst:7:31: error: the first value of a variable of Option<@Queue> is `.None`
```

A module variable can also hold another `Option` that memory holds, such
as `Option<u64>`. Its initial value is `.None` or `.Some` of a constant,
and it has the layout of the `Option` in memory, as
[Option constants and variables](/docs/options/#option-constants-and-variables)
gives:

```wyst
var pending: Option<u64> = .None

pub fn post(event: u64) {
  pending = .Some(event)
}

pub fn take() -> Option<u64> {
  const event = pending
  pending = .None

  return event
}
```

Each module variable is in the ELF file with its initial value, in the
section `.data`. The program does not need to clear memory before it
starts.

## Locals

`const name = value` in a function body declares a local that cannot
change. `var name: T = value` declares a local `var`, which an assignment
can change while its name is in scope. As a module variable, a local `var`
has the type `bool`, `u8` to `u64`, or `i8` to `i64`, and it can also
have a [`#[bits]` struct](/docs/enums-and-bit-structs/#values) type, an
[enum](/docs/enums-and-bit-structs/#enum-values) type, also with values,
an address type, an [`Option`](/docs/options/#option-variables) type, a
[slice](/docs/addresses/#slices) type, or a
[struct value](/docs/structs/#struct-values) type. The type is optional
when the value has a type:

```wyst
fn sum(limit: u64) -> u64 {
  var total: u64 = 0

  var i = limit
  for i != 0 {
    total += i
    i -= 1
  }

  return total
}
```

An assignment gives an enum with values a new tag and value, and the value
of the variant can read the `var`: it reads the value before the
assignment:

```wyst
enum Shape: u8 {
  Empty = 0
  Line(u64) = 1
}

fn length(shape: Shape) -> u64 {
  match shape {
    .Line(n) { return n }
    _ { return 0 }
  }
}

fn grown(n: u64) -> u64 {
  var shape: Shape = .Empty
  shape = .Line(n)
  shape = .Line(length(shape) + 1)

  return length(shape)
}
```

The value of a `const` can be an
[`if` or `match` value](/docs/control-flow/#if-and-match-values), so a
local that a condition selects needs no `var`:

```wyst
fn edge(left: u64, width: u64, right: bool) -> u64 {
  const x = if right { left + width } else { left }
  return x
}
```

A local `var` of an `Option` of an address goes along a list of records,
as [Lists](/docs/addresses/#lists) gives. Each assignment gives it the
next link:

```wyst
struct Record {
  value: u64
  next: Option<@Record>
}

fn length(first: Option<@Record>) -> u64 {
  var count: u64 = 0
  var current = first

  for {
    const record = current else { break }
    current = load(@record.next)
    count += 1
  }

  return count
}
```

A local `var` of another `Option` keeps a value that a loop finds, as
[Option variables](/docs/options/#option-variables) gives, and a local
`var` of an address goes from one record to the next, as
[Lists](/docs/addresses/#lists) gives. `var name = value else { ... }`
and `var name = value?` give the value of `.Some` or of `.Ok` to a new
local `var`, as `const` does.

A local `var` of another type, such as a `string` that is not in an
`Option`, or a `Result`, is not implemented now:

```wyst fails
fn greet() {
  var text = "hello\n"
}
```

```text
main.wyst:2:14: error: a local `var` that holds string is not implemented now
```

A condition or an arm of a `match` gives a local `var` a bound until an
assignment can change it, as
[Index proofs](/docs/index-proofs/#local-variables) gives.

A parameter cannot change:

```wyst fails
fn count(limit: u64) {
  limit = 0
}
```

```text
main.wyst:2:3: error: cannot assign to parameter `limit`
```

A block cannot have two locals with one name:

```wyst fails
fn total(a: u64, b: u64) -> u64 {
  const sum = a + b
  const sum = sum + 1
  return sum
}
```

```text
main.wyst:3:9: error: a second local `sum` in this block
```

A local of the body can hide a parameter, and a local of an inner block
or a loop variable can hide a local of an outer block:

```wyst
fn scaled(value: u64) -> u64 {
  const value = value * 2
  if value > 100 {
    const value = value - 100
    return value
  }

  return value
}
```

A local is not a constant, also when `const` declares it, because the
compiler does not compute its value.

`_ = value` computes the value and keeps nothing, and a loop variable `_`
counts the passes with no name:

```wyst
var sent: u64 = 0

fn send(byte: u8) -> u64 {
  sent += 1
  return sent
}

fn greet(count: u64) {
  _ = send(72)

  for _ in 0 ..< count {
    _ = send(33)
  }
}
```

In the module that declares a linear type, `_ = value` consumes a value
of that type, as [Linear values](/docs/functions/#linear-values) gives. A
local cannot be `_`, so `_ = value` is the one statement that drops a
value:

```wyst fails
fn next(x: u8) -> u8 {
  return x + 1
}

fn skip(x: u8) {
  const _ = next(x)
}
```

```text
main.wyst:6:9: error: a local cannot be `_`; `_ = value` drops a value
```

### Local arrays

`var name: [N]T` with no value declares an array in the stack frame of the
function, to the end of its block. Each element is 0 when the statement
runs, also in each pass of a loop:

```wyst
const size: u64 = 8

fn sum(bytes: lend @[]u8) -> u64 {
  var total: u64 = 0

  for byte in bytes {
    total += widen(byte)
  }

  return total
}

fn run() -> u64 {
  var bytes: [size]u8
  store(@bytes[2], 7)

  return sum(@bytes[1 ..])
}
```

The name is not a value: `@bytes` is the address of the array,
`load(@bytes[i])` reads an element, and `store` writes the array or an
element. The address is a [lent address](/docs/addresses/#lent-addresses),
so no address of the array lives after its block, and only a `lend`
parameter takes it:

```wyst fails
fn scratch() -> @var [8]u8 {
  var bytes: [8]u8
  return @bytes
}
```

```text
main.wyst:3:10: error: this address is lent: it comes from a local array or from a `lend` parameter, so the function cannot keep it here
```

An array whose element holds a `string`, or has a fixed field that is not
0, is an error, because 0 is not its value. A first value is not
implemented now:

```wyst fails
fn run() -> u8 {
  var bytes: [2]u8 = [1, 2]
  return load(@bytes[0])
}
```

```text
main.wyst:2:22: error: the first value of a local array is not implemented now: the array starts as 0, and `store` writes it
```

The arrays and the stack slots of a function take at most 4080 bytes, as
[Frames](/docs/code-generation/#frames) gives, and the
[stack check](/docs/layout-files/#stacks) counts them. A naked function has
no frame, so a local array in it is an error.
