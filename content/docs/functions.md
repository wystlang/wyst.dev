---
title: Functions
summary: Parameters, parameters with a limit, call cycles, results, never, results that must be used, linear values, lending, linear values in memory, and inline functions.
---

## Declaring a function

`fn name(parameters) -> Result { body }` declares a function. A parameter
is `name: Type`. A function has at most 8 parameters, and they take at
most 8 registers: an
[enum with values](/docs/enums-and-bit-structs/#enums-with-values) and
a [slice](/docs/addresses/#slices) take two; a
[struct value](/docs/structs/#struct-values) takes one for each field,
but a field that is a plain struct takes those of its own fields; an
`Option` and a [`Result`](/docs/options/#result) take one for the tag
and then those of the value; and a
[struct with no fields](/docs/structs/#structs-with-no-fields) takes
none, so it does not count. A function without `->` returns no
value.

```wyst
fn max(a: u64, b: u64) -> u64 {
  if a > b {
    return a
  }
  return b
}
```

A parameter has a value type, an
[enum](/docs/enums-and-bit-structs/#enum-values), a
[`#[bits]` struct](/docs/enums-and-bit-structs/#values), a
[struct value](/docs/structs/#struct-values), a
[struct with no fields](/docs/structs/#structs-with-no-fields), an
address type, which [Addresses and memory](/docs/addresses/) describes, a
slice type `@[]T`, which [Slices](/docs/addresses/#slices) describes,
`string`, which [Values and types](/docs/values/#strings) describes, an
`Option`, which [Optional values](/docs/options/) describes, or a
`Result`, which [Result](/docs/options/#result) describes. A
parameter of a linear type with `xfer` takes the value, and one without
`xfer` lends it, as [Linear values](#linear-values) gives. A parameter of
a `#[bits]` struct type takes only a value of that type, so a call that
gives two such arguments in the wrong order, or an integer there, is an
error, and `bitcast` gives the struct from an integer, as
[Values](/docs/enums-and-bit-structs/#values) gives. A function cannot
change its parameters: it changes memory through an `@var` address.

The signature gives the access of each address and slice parameter:
`@var T` where the function, or a function that it calls, stores through
the address, gives it to [`bitcast`](/docs/addresses/#bitcast) as a
`u64`, or gives it to a position that takes only an `@var`, such as a
field `@var T` or an `@var T` result, and `@T` where it only reads
through it. A naked function, and a function with an `asm` block that
does not return, take each address and slice parameter as `@var`, also
in an `Option` or a `Result`, and a `string` parameter of one of them,
also in an `Option` or a `Result`, is an error, because their lines can
store through the register of a parameter. An `@var` argument converts
to an `@T` parameter, but a read-only address, such as the address of a
constant table or of a byte of a string, is not an argument of an `@var`
parameter, as [Read-only addresses](/docs/addresses/#read-only-addresses)
gives. The compiler checks each access in one function, and it infers no
store through a parameter. `lend` before the type, as in
`bytes: lend @[]u8`, says that the function does not keep the address, as
[Lent addresses](/docs/addresses/#lent-addresses) gives.

No call starts the entry, so no string literal gives its parameters, and
a `string` parameter of the entry, also in an `Option` or a `Result`, is
not implemented now.

A parameter `_` takes its argument and gives it no name, so the body
cannot read it:

```wyst
fn second(_: u64, b: u64) -> u64 {
  return b
}
```

Each other parameter has a name of its own. A second parameter with the
same name is an error:

```wyst fails
fn add(a: u64, a: u64) -> u64 {
  return a + a
}
```

```text
main.wyst:1:16: error: a second parameter `a`
```

## Parameters with a limit

`#[below(n)]` before a parameter of type `u8`, `u16`, `u32`, or `u64`
gives it the limit `n`, a constant from 1 to the highest value of the
type, as for a [field with a limit](/docs/structs/#fields-with-a-limit).
Each argument needs a proof that it is below `n`, as an
[index](/docs/index-proofs/) does, so the parameter is at most `n - 1`,
and the call has no test at run time. The parameter is also at most the
highest value of its arguments, as for each
[parameter](/docs/index-proofs/#parameters-and-variables). Here `index`
is at most 5, so the shift amount `index << 3` is at most 40:

```wyst
const address: u64 = 0x0256_616c_6501

fn address_byte(#[below(6)] index: u64) -> u8 {
  return truncate(address << (index << 3) >> 40)
}

fn first_byte() -> u8 {
  return address_byte(0)
}
```

An argument that the checker cannot prove is an error. `slot + 1` can be
4, so `next` needs a test of `slot` before the call:

```wyst fails
const slots: u64 = 4

fn next(#[below(slots)] slot: u64) -> u64 {
  return pick(slot + 1)
}

fn pick(#[below(slots)] slot: u64) -> u64 {
  return slot
}
```

```text
main.wyst:4:20: error: the checker cannot prove that the argument of a parameter with a limit is less than 4
```

A limit on a parameter of another type is an error. The code can start
the entry and a naked function with no call, so no argument gives the
proof there, and a limit on a parameter of these is an error.

## Call cycles

A call that can come back to a function that did not return makes a
call cycle. Each call puts a frame on the stack, so the
[stack check](/docs/boot-and-exceptions/#the-size-of-the-stack) refuses
a cycle with no bound. A cycle has a bound when each function of the
cycle has exactly one parameter with a limit, and each call of the cycle
gives that parameter the parameter with a limit of the caller plus a
constant of 1 or more, as in `skip(values, next, level + 1)`. The value
then rises along each path of the cycle and stays below each limit, so a
stack holds at most `n` frames of a function of the cycle with the limit
`n`, and the check counts each of these frames, as
[Stacks](/docs/layout-files/#stacks) gives. A call in the body of an
inline function is in the code of its caller, and the compiler does not
take its argument as the parameter of that caller plus a constant, so a
cycle with such a call is an error.

The code, not the compiler, tests the level before the call, so input
with too many levels gets a result and no trap. Here `skip` moves past a
value of a nested format, as a parser does:

```wyst
const levels: u64 = 4

// Moves past the value at `at` of `values`, in which a byte N above 0
// starts a list of N values, and gives the place after it.
fn skip(values: @[]u8, at: u64, #[below(levels)] level: u64) -> Option<u64> {
  if at >= len(values) {
    return .None
  }

  const count: u64 = widen(load(@values[at]))
  var next = at + 1

  if count == 0 {
    return .Some(next)
  }

  if level >= levels - 1 {
    return .None
  }

  for _ in 0 ..< count {
    const after = skip(values, next, level + 1)?
    next = after
  }

  return .Some(next)
}
```

## Results

A result is a value type, an enum, a `#[bits]` struct, a
[struct value](/docs/structs/#struct-values), a struct with no fields,
an address type, a [slice](/docs/addresses/#slices) type,
[`string`](/docs/values/#strings), `Option<T>`, `Result<T, E>`, or `never`. A result takes at most 8 registers, so a struct result takes
at most 8. A result of a `#[bits]` struct type, also in an
`Option`, takes only a value of that type, as a parameter does. A function with a result must not reach the end of its
body.
Each path ends with `return`, with a call to a `never` function such as
`trap()`, with a `for {}` without a `break`, or with an
[`asm -> never` block](/docs/assembly/#blocks-that-do-not-return). A
function that returns `never` cannot use `return`.

```wyst fails
fn sign(x: u8) -> u8 {
  if x > 0 {
    return 1
  }
}
```

```text
main.wyst:1:4: error: function `sign` can reach its end without `return`
```

The checker infers the highest value of a value result from the value
of each `return`, and each call has it, so a call can be an index. Here
each result of `slot` is at most 3:

```wyst
fn slot(ticket: u64) -> u64 {
  return ticket % 4
}

fn mark(table: @var [4]u64, ticket: u64) {
  store(@table[slot(ticket)], 1)
}
```

A function that calls itself, also through other functions, gives its
result only the highest value of its type.
[Index proofs](/docs/index-proofs/#results) gives the rules.

[Optional values](/docs/options/) describes `Option<T>`, and
[Result](/docs/options/#result) describes `Result<T, E>`.

## Results must be used

A value result and an address result must be used. A call with a value
result is a value as each other value is: an operand, an argument, a
condition, or the value of `const`, an assignment, or `return`:

```wyst
var count: u8 = 0

fn above(x: u8, limit: u8) -> bool {
  return x > limit
}

fn next(x: u8) -> u8 {
  return x + 1
}

fn clamp(x: u8) -> u8 {
  if !above(x, 100) {
    count = next(count)
    return next(next(x)) + 1
  }
  return 100
}
```

The calls in a value run from left to right, and each load and each
register access stays before or after each call, as in the source. Thus
in `count + next(x)`, the value of `count` is the one before `next` runs.

A call statement that drops the result is an error:

```wyst fails
fn next(x: u8) -> u8 {
  return x + 1
}

fn skip(x: u8) {
  next(x)
}
```

```text
main.wyst:6:3: error: the `u8` result of this call is not used
```

A statement of a builtin with a value, such as `load(p)` or `len(s)`, and
a [register read](/docs/registers/) alone are errors in the same way.

`_ = next(x)` calls `next` and keeps nothing, so it drops the result:

```wyst
fn next(x: u8) -> u8 {
  return x + 1
}

fn skip(x: u8) {
  _ = next(x)
}
```

An `Option` result and a `Result` result are must-use, so `_ = value`
cannot drop them: `else`, `?`, or `match` takes them, as
[Optional values](/docs/options/#must-use) shows.

## never

`never` is the result of a function that does not return. A call to a
`never` function ends its block, so a statement after it is an error, as a
statement after `return` is.

```wyst
fn halt() -> never {
  for {
    asm {
      wfe
    }
  }
}
```

`trap()` is a builtin `never` call. It stops the program with the
instruction `brk #0`, and the exception vectors decide what happens next.

```wyst fails
fn stop() {
  trap()
  stop()
}
```

```text
main.wyst:3:3: error: this statement is not reachable
```

## Linear values

`linear` before a [`#[bits]` struct](/docs/enums-and-bit-structs/#bit-structs)
or a [struct with no fields](/docs/structs/#structs-with-no-fields)
makes its type linear. A value of a linear type stands for a duty that the
program must do, such as the end of an interrupt that it acknowledged. No
path can drop the value: each path gives it to an `xfer` parameter or to
`return`, or the module that declares the type consumes it with `_ = v`.
This is also true for a path that ends at a call of a `never` function or
in an [`asm -> never` block](/docs/assembly/#blocks-that-do-not-return):
the code that runs next does not do the duty of the value. Only a path to
`trap()`, which stops the program, and a path into a `for {}` without a
`break`, which does not end, keep the value with no error.

```wyst
#[bits]
linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

#[sysreg]
const ICC_IAR1_EL1: readonly u64 {
  INTID: u16 at 0..=15
}

#[sysreg]
const ICC_EOIR1_EL1: writeonly u64 {
  INTID: u16 at 0..=15
}

var ticks: u64 = 0

fn acknowledge() -> Option<Interrupt> {
  const intid = ICC_IAR1_EL1.read().INTID
  if intid == 1023 {
    return .None
  }

  return .Some({ NUMBER = intid })
}

fn end(interrupt: xfer Interrupt) {
  ICC_EOIR1_EL1.write(INTID = interrupt.NUMBER)
  _ = interrupt
}

fn handle() {
  const interrupt = acknowledge() else { return }
  if interrupt.NUMBER == 30 {
    ticks += 1
  }

  end(xfer interrupt)
}
```

`p: xfer T` is a parameter that takes the value. `xfer v` at the call gives the linear local or
parameter `v` to it, so the reader sees each call that takes the value,
and no path after the call can use `v`. `xfer` is optional where `v` is
dead: in `return v` and `return .Some(v)`, at the end of a block of an
`if` or `match` value, and in `_ = v`. A call or a literal goes to an
`xfer` parameter without `xfer`. `v.F` reads a field and keeps `v`.

A path that keeps the value to a `return`, to a `break` or `continue`
that leaves its block, to the end of its block or function, or to a call
of a `never` function other than `trap()` or an `asm -> never` block,
drops it, which is an error:

```wyst fails
#[bits]
linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

fn acknowledge() -> Option<Interrupt> {
  return .Some({ NUMBER = 30 })
}

fn end(interrupt: xfer Interrupt) {
  _ = interrupt
}

fn handle(stop: bool) {
  const interrupt = acknowledge() else { return }

  if stop {
    return
  }

  end(xfer interrupt)
}
```

```text
main.wyst:18:5: error: this path drops linear local `interrupt`
```

Here the path through the call of `idle` does not end the interrupt:

```wyst fails
#[bits]
linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

fn acknowledge() -> Option<Interrupt> {
  return .Some({ NUMBER = 30 })
}

fn end(interrupt: xfer Interrupt) {
  _ = interrupt
}

fn idle() -> never {
  for {
    asm {
      wfi
    }
  }
}

fn handle(stop: bool) -> never {
  const interrupt = acknowledge() else { idle() }

  if stop {
    idle()
  }

  end(xfer interrupt)
  idle()
}
```

```text
main.wyst:26:5: error: this call does not return, so it drops linear local `interrupt`
```

The call takes `v` only after its last argument, as the code does. Thus
a later argument cannot use `v`, and a `?`, a `return`, a `break`, a
`continue`, a call of a `never` function, or an `asm -> never` block in a
later argument, also in a call in that argument, keeps `v`. Here the path
through `?` drops the interrupt:

```wyst fails
#[bits]
linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

fn acknowledge() -> Option<Interrupt> {
  return .Some({ NUMBER = 30 })
}

fn priority() -> Option<u8> {
  return .Some(1)
}

fn end(interrupt: xfer Interrupt, level: u8) {
  _ = interrupt
}

fn handle(raise: bool) -> Option<u8> {
  const interrupt = acknowledge()?
  end(xfer interrupt, if raise {
      const level = priority()?
      level
    } else {
      0
    },
  )

  return .Some(0)
}
```

```text
main.wyst:21:21: error: this path drops linear local `interrupt`
```

A call, a literal, or an `if` or `match` value as the argument of an
`xfer` parameter also goes to the call only after the last argument.
Thus a `?`, a `return`, a `break`, a `continue`, a call of a `never`
function other than `trap()`, or an `asm -> never` block in a later
argument that leaves the call drops the value, which is an error. A
`break` or `continue` of a loop in the argument stays in the call, so it
is correct. Here the path through `?` drops the interrupt of `timer()`:

```wyst fails
#[bits]
linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

fn timer() -> Interrupt {
  return { NUMBER = 30 }
}

fn priority() -> Option<u8> {
  return .Some(1)
}

fn end(interrupt: xfer Interrupt, level: u8) {
  _ = interrupt
}

fn handle(raise: bool) -> Option<u8> {
  end(timer(), if raise {
      const level = priority()?
      level
    } else {
      0
    },
  )
  return .Some(0)
}
```

```text
main.wyst:20:21: error: this path drops the linear value of an earlier argument of a call, which the call takes only after its last argument
```

A use after `xfer` is an error even when only one path gave the value
away. The error points to the use, then to the name in the earlier
transfer. If several transfers can reach the use, the checker shows the
first in source order. A call that lends the value leaves it available.
In this example the first call takes `interrupt` on line 16 and the
second tries to use it on line 17.

```wyst fails
#[bits]
linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

fn acknowledge() -> Option<Interrupt> {
  return .Some({ NUMBER = 30 })
}

fn end(interrupt: xfer Interrupt) {
  _ = interrupt
}

fn handle() {
  const interrupt = acknowledge() else { return }
  end(xfer interrupt)
  end(xfer interrupt)
}
```

```text
main.wyst:17:12: error: linear local `interrupt` is used after a path gave it away at main.wyst:16:12
```

`.Some(v)` gives the value away, as in `return .Some(v)`. An argument of
a parameter that lends the value keeps it, as
[Lending a linear value](#lending-a-linear-value) gives. Each other use
of a linear value copies it, which is an error. A linear value is not its
backing integer, and a second local cannot hold it:

```wyst fails
#[bits]
linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

fn acknowledge() -> Option<Interrupt> {
  return .Some({ NUMBER = 30 })
}

fn end(interrupt: xfer Interrupt) {
  _ = interrupt
}

fn handle() -> u16 {
  const interrupt = acknowledge() else { return 0 }
  const number: u16 = interrupt
  end(xfer interrupt)

  return number
}
```

```text
main.wyst:16:23: error: linear local `interrupt` cannot be copied: only a field read, a lent argument, `xfer interrupt`, `return interrupt`, and `_ = interrupt` use it
```

Only the module that declares a linear type makes its value with a
literal and consumes its value, also when the type is `pub`. Another
module gets a value from a function of the declaring module, so a value
shows that such a function gave it. Fields have no visibility, so another
module reads the fields of a value, but it only gives a value away:

```wyst irq/interrupts.wyst
#[bits]
pub linear struct Interrupt: u16 {
  NUMBER: u16 at 0..=15
}

pub fn end(interrupt: xfer Interrupt) {
  _ = interrupt
}
```

```wyst
import irq.interrupts

fn handle(interrupt: xfer interrupts.Interrupt) {
  interrupts.end(xfer interrupt)
}
```

```wyst fails
import irq.interrupts

fn handle(interrupt: xfer interrupts.Interrupt) {
  _ = interrupt
}
```

```text
main.wyst:4:7: error: only module `irq.interrupts`, which declares the linear type Interrupt, can consume its value
```

A literal in another module is an error in each place of a value: a
local `const`, an argument, a `return`, `.Some(...)`, and an `if` or
`match` value:

```wyst fails
import irq.interrupts

fn spurious() {
  interrupts.end({ NUMBER = 1023 })
}
```

```text
main.wyst:4:18: error: only module `irq.interrupts`, which declares the linear type Interrupt, can make its value with a literal
```

The body of a loop can run again, so a pass cannot give away a linear
local from outside the loop and then go to the next pass. A path that
gives it away and then leaves the loop is correct. The condition of
`for cond {}` runs before each pass, so it is part of the loop: when the
condition gives a linear value away, each path of the body must leave the
loop with `break` or `return`.

The statements `acknowledge() else { return }` and `acknowledge()?` drop
the value of `.Some`, so they are errors with a linear value. A local
`var` and a module constant of a linear type are errors: an assignment
would lose the value of the `var`, and each use of the constant would give
a new value. A `linear` plain struct with fields and a `linear` enum are
also errors. A module variable of a linear type is not implemented now.

An [`Option`](/docs/options/) of a linear type is a linear value too, as a
local `const` or an `xfer` parameter: each path gives it away with `xfer`, or
unwraps it with `match`, `else`, or `?`, which then gives the value of `.Some`
its own duty. A parameter of such an `Option` without `xfer` is not implemented
now:

```wyst
#[bits]
linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

fn free(frame: xfer Frame) {
  _ = frame
}

fn free_both(first: xfer Frame, second: xfer Option<Frame>) {
  free(xfer first)

  match second {
    .Some(frame) { free(xfer frame) }
    .None {}
  }
}
```

### Lending a linear value

A parameter of a linear type without `xfer`, such as `held: Held`, lends
the value for the call. The argument is a linear local or parameter
without `xfer`, and the caller keeps it, so a path after the call can use
it. The function can read the fields of the value and lend it again, but
it cannot consume it, give it to an `xfer` parameter other than of a
`never` function, or return it. The function does not own the value, so
the end of the function and a path to a call of a `never` function do
not drop it. A
[struct with no fields](/docs/structs/#structs-with-no-fields) has no
bytes, so a linear one is a proof that takes no register, such as
the proof that the CPU holds a lock:

```wyst
pub linear struct Held {}

var word: u64 = 0

pub fn lock() -> Held {
  word = 1
  return {}
}

pub fn unlock(held: xfer Held) {
  word = 0
  _ = held
}

fn change(held: Held, value: u64) {
  word = value
}

fn update(value: u64) {
  const held = lock()
  change(held, value)
  change(held, value + 1)
  unlock(xfer held)
}
```

Each function that needs the lock takes `held: Held`, so a call without
the lock is an error, as after `unlock`:

```wyst fails
pub linear struct Held {}

pub fn lock() -> Held {
  return {}
}

pub fn unlock(held: xfer Held) {
  _ = held
}

fn change(held: Held) {}

fn update() {
  const held = lock()
  unlock(xfer held)
  change(held)
}
```

```text
main.wyst:16:10: error: linear local `held` is used after a path gave it away at main.wyst:15:15
```

The callee uses the value for the call. When a path reaches the call,
another argument of the call cannot give the value away:

```wyst fails
pub linear struct Held {}

pub fn lock() -> Held {
  return {}
}

pub fn unlock(held: xfer Held) -> u64 {
  _ = held
  return 0
}

fn change(held: Held, value: u64) {}

fn update() {
  const held = lock()
  change(held, unlock(xfer held))
}
```

```text
main.wyst:16:10: error: the call lends this value, so another argument cannot give it away
```

A function cannot release a lock that its caller lends:

```wyst fails
pub linear struct Held {}

pub fn unlock(held: xfer Held) {
  _ = held
}

fn change(held: Held) {
  unlock(xfer held)
}
```

```text
main.wyst:8:15: error: the caller lends linear parameter `held`, so the function cannot give it away or consume it, except in a call of a `never` function; `held: xfer Held` takes the value
```

A function that returns `never` does not give control back to its
caller, so the caller does not use the value again. Thus an `xfer`
parameter of such a function can take a value that the caller of the
function lends. The kernel uses this when a thread waits: the kernel
call lends the lock, and the function that runs the next thread
releases it:

```wyst
pub linear struct Held {}

pub fn unlock(held: xfer Held) {
  _ = held
}

fn run_next(held: xfer Held) -> never {
  unlock(xfer held)
  trap()
}

fn wait(held: Held, ready: bool) -> u64 {
  if !ready {
    run_next(xfer held)
  }
  return 1
}
```

### Linear values in memory

Memory can hold an `Option` of a linear `#[bits]` struct: a field of a plain
struct, an element of an array in it, and the target of an address or of a
slice. The memory then owns the value. The `Option` is one word of the size of
the struct, and 0 is `.None`, so memory of zeros owns nothing. A value of the
struct whose bits are all 0 reads back as `.None`, and the compiler does not
check for one.

Three forms use such a place, and no other form reads or writes it:

- `xfer load(p)` takes the value out of the memory and writes `.None` there,
  so no code can take it two times. `p` is an `@var` address.
- `match load(p)` lends the value to the arm `.Some(v)`, which can only read
  the fields of `v`. It also takes a read-only address.
- `store(p, value)` puts a value in the memory. A store over a value would
  lose it, so the `store` needs a proof that the place holds `.None`. The arm
  `.None` of a `match load(p)` gives the proof, and so does `xfer load(p)`.

```wyst
#[bits]
pub linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

pub struct Thread {
  id: u64
  stack: Option<Frame>
}

fn free(frame: xfer Frame) {
  _ = frame
}

pub fn give(thread: @var Thread, frame: xfer Frame) {
  match load(@thread.stack) {
    .None { store(@thread.stack, .Some(xfer frame)) }
    .Some(_) { trap() }
  }
}

pub fn stack_of(thread: @Thread) -> u64 {
  return match load(@thread.stack) {
    .Some(frame) { frame.ADDRESS }
    .None { 0 }
  }
}

pub fn end(thread: @var Thread) {
  const frame = xfer load(@thread.stack) else { return }
  free(xfer frame)
}
```

A `store` with no proof is an error:

```wyst fails
#[bits]
pub linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

pub struct Thread {
  id: u64
  stack: Option<Frame>
}

fn give(thread: @var Thread, frame: xfer Frame) {
  store(@thread.stack, .Some(xfer frame))
}
```

```text
main.wyst:12:3: error: this `store` can lose a linear value, because the checker cannot prove that the place holds `.None`; the arm `.None` of `match load(p)` and `xfer load(p)` prove it for the same place `p`
```

The `store` and the proof name one place: the same names, fields, and
indexes, and no index with a call or a `load`. The proof ends where the memory
can change: at a call of a function, a `store`, an `xfer load`, an `asm` block,
the start of an `undo` block, and an assignment to a `var` that the place uses.
Thus a call that gives the value comes before the `match`, and its result goes
to a local:

```wyst fails
#[bits]
pub linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

pub struct Thread {
  id: u64
  stack: Option<Frame>
}

fn make(address: u64) -> Option<Frame> {
  return .Some({ ADDRESS = address })
}

fn fill(thread: @var Thread, address: u64) {
  match load(@thread.stack) {
    .None { store(@thread.stack, make(address)) }
    .Some(_) { trap() }
  }
}
```

```text
main.wyst:17:13: error: this `store` can lose a linear value, because the checker cannot prove that the place holds `.None`: a path ended the proof at main.wyst:17:34, where the memory can change; the arm `.None` of `match load(p)` and `xfer load(p)` prove it for the same place `p`
```

```wyst
#[bits]
pub linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

pub struct Thread {
  id: u64
  stack: Option<Frame>
}

fn make(address: u64) -> Option<Frame> {
  return .Some({ ADDRESS = address })
}

fn fill(thread: @var Thread, address: u64) {
  const frame = make(address)

  match load(@thread.stack) {
    .None { store(@thread.stack, xfer frame) }
    .Some(_) { trap() }
  }
}
```

Where two paths join, the proof holds only when it holds on each path. Thus a
proof in the right operand of `&&` or `||` holds only in that operand, and a
proof in the condition of an `else if` does not hold after the `if`.

A copy of the value would make a second one, so a `load` in another position,
a `load` or a `store` of the whole record, and a view of its bytes are
errors:

```wyst fails
#[bits]
pub linear struct Frame: u64 {
  ADDRESS: u64 at 0..=63
}

pub struct Thread {
  id: u64
  stack: Option<Frame>
}

fn stack_of(thread: @var Thread) -> u64 {
  const frame = load(@thread.stack) else { return 0 }
  return frame.ADDRESS
}
```

```text
main.wyst:12:17: error: `load` does not take the linear value of Option<Frame> from its memory: `xfer load(p)` takes it, and `match load(p)` reads its fields
```

The proof is for one CPU. When another CPU can change the record, hold the
lock of the record from the `match` to the `store`. The compiler also does not
check that a record gives its values back before its own memory goes away, so
the code that ends a record takes each of them first.

A linear type in memory without the `Option`, an `Option` in memory of a
linear struct with no fields, and a module variable, a local array, and a
constant table with such an `Option` are not implemented now.

## Inline functions

`#[inline] fn` is copied into each caller, and it has no code of its own.
A `return` in an inline function ends only the copied body.

```wyst
var total: u64 = 0

#[inline]
fn add(n: u64) {
  if n == 0 {
    return
  }

  total += n
}

fn add_two() {
  add(1)
  add(2)
}
```

An inline function cannot call itself, directly or through other inline
functions. It cannot be naked or the entry, and it cannot have an `asm`
block that does not return, as
[Physical registers](/docs/assembly/#physical-registers) gives.

A call of an inline function also copies the inline functions that it calls,
so the code can double at each function of a chain. Thus the copies have
limits:

- All the copies of a build have at most 262,144 statements, values, and
  lines of `asm` blocks. A value is each operator, call, constant, and name
  of an expression, and each pattern of a `match` on an integer or an enum.
  A store of a literal of at most 4096 bytes also counts its size divided
  by its alignment, because the code can have that number of stores of its
  zero bytes. One inline function has the same limit with the copies in it,
  also when no function calls it.
- Inline calls nest at most 16 levels deep, from the first inline function
  to the last one.

The error is at the call that passes the limit. The body of `wait` has
32,000 lines, so a copy of `wait_more` has 128,000, and the third copy
passes the limit:

```wyst fails
#[inline]
fn wait() {
  asm {
    for i in 0 ..< 32_000 {
      nop
    }
  }
}

#[inline]
fn wait_more() {
  wait()
  wait()
  wait()
  wait()
}

fn wait_long() {
  wait_more()
  wait_more()
  wait_more()
}
```

```text
main.wyst:21:3: error: the copies of inline functions in the build have more than 262144 statements, values, and `asm` lines, with this copy of `wait_more`
```

An inline function has the section of its module and the EL of that
section, as [Function sections](/docs/layout-files/#function-sections)
gives. Thus a call of an inline function cannot cross the boundary of
`.el0`, as [Calls between
sections](/docs/layout-files/#calls-between-sections) gives. Here `twice`
is in `.text`, so `quad`, in `.el0`, cannot call it:

```wyst fails
#[inline]
fn twice(x: u64) -> u64 {
  return x + x
}

#[section(.el0)]
fn quad(x: u64) -> u64 {
  return twice(twice(x))
}
```

```text
main.wyst:8:10: error: `main.quad` of `.el0` calls `main.twice` of `.text`, but a function of `.el0` can call only functions of `.el0`
```

## Which functions get code

The compiler checks every function. It generates code only for the
functions that the entry, an exception vector table, or a
[function symbol](/docs/layout-files/#function-symbols) of the layout can
reach, through calls and `@`. Thus a module can keep a function that the program does not
use, at no cost.

Generic functions are not implemented now. A call gives the arguments in
the order of the parameters, with no names. Named arguments are only for
register writes.
