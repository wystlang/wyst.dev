---
title: Goals and rules
summary: What Wyst is for, the rules that keep it small, and what it leaves out.
---

The goal of Wyst is low-level code that a reader can read and reason about.
The language has 19 keywords and about 25 builtin names, and it aims
to have no feature that kernel code does not use. The programmer writes
only what the compiler cannot infer.

Some goals on this page name forms that are not implemented now.
[Compiler status](/docs/status/) tells what the compiler implements now.

## What Wyst keeps

These properties together are the reason for the language:

- **Memory safety** in the safe subset, proved from the origin of each
  address, with no lifetime syntax and no runtime. Now, the index proofs
  and the rules for addresses give this: an address leaves its function
  only as the [result](/docs/addresses/#address-results), and each index
  is proved. Each `bitcast` marks a fact that the program trusts.
- **Linear resources.** A `linear` value cannot leave a path without the
  declaring module consuming it, also a path that ends at a call of a
  `never` function other than `trap` or at an `asm -> never` block. Thus
  the compiler refuses a path that forgets the end-of-interrupt write, as
  [Linear values](/docs/functions/#linear-values) shows.
- **Typed registers.** Register maps, devices, and system registers are
  declarations that the compiler understands.
- **Deterministic output.** The compiler writes AArch64 ELF files without
  LLVM, and identical inputs give byte-identical files. Inspection of the
  proofs and the costs is not implemented now.
- **No undefined behavior** as an input to optimization. Trust is tied to
  the operation that asserts it, such as `bitcast`.
- **Checked assembly** in the same type system.

## Rules

- A keyword starts a declaration or a statement. Everything else is a
  builtin name, an attribute, or an argument, and none of those is a
  keyword.
- A new word, clause, attribute, or layout key needs a user in the kernel
  before it enters the language.
- The compiler infers what a function body proves. The program compiles as
  one unit, so every call has a known body. A signature states only
  types, parameter modes, and the limits of parameters.
- Delete before you document.

## What the compiler infers

A signature states only types, parameter modes, and the
[limits of parameters](/docs/functions/#parameters-with-a-limit). The
compiler infers the rest from the body:

- The type of an address gives its access, `@T` or `@var T`, so the
  compiler infers no store through a parameter and no address that a
  function keeps. `lend` before the type of a parameter says that the
  function does not keep the address, as
  [Lent addresses](/docs/addresses/#lent-addresses) gives, and the
  compiler checks each function alone.
- There are no effect clauses. Inference of the effects of each call is not
  implemented now.
- Each value result, address result, `Option` result, and `Result`
  result of a call must be used. A linear value must also be used, and an
  unread binding does not count as a use.
- There are no function pointer types.
- An `else` block that must exit replaces manual unwrap arms. No keyword
  marks the unwrap: `const x = f()` keeps the `Option` or the `Result`,
  and `else`, `?`, or a `match` with the patterns of its variants unwraps
  it.

## Optimization

Compiler work may be hidden; runtime behavior may not. The compiler removes
the loads, stores, and temporary values that it makes, and it keeps each
call, branch, and device or system register access that the source has.
A call to an `#[inline]` function becomes a copy of its body. See
[Code generation](/docs/code-generation/).

## Conventions

Each convention removes a keyword with a rule that another language
already proved:

- `pub` marks an exported name. The case of a name carries no meaning.
- The file is the module, as in Zig. A directory only groups modules.
- `struct` and `enum` name themselves. There is no `type` keyword.
- `for` is the one loop. `for cond {}` loops on a condition.
- `import name path` gives an alias.
- `_ = v` consumes a value.
- Fields have no visibility. The programmer, not the compiler, keeps the
  invariants of a type. `linear` stays sound, because only the declaring
  module makes a linear value with a literal and consumes it.
- `never` is a type name.
- Hardware declarations are attributes on ordinary declarations, such as
  `#[naked] fn` and `#[register_map] struct`.
- A struct lays out its fields in declaration order with natural
  alignment, as C does, or with no padding when it is `#[packed]`.
- Stack setup and memory barriers are `asm` lines.
- Layouts are a separate file format that the build reads, as `go.mod` is.

## Not in the language

These have no user in the kernel. Each one needs a user and a design
change before it enters:

- concurrency clauses, contracts, and compile-time meta-operations;
- labels and `goto`: `break`, `continue`, and `return` leave a block;
- a `mut` parameter: a function changes memory through an `@var` address;
- interfaces, methods, and named arguments of a function: the build
  selects the module of a target, and a `match` selects a function;
- `align_of`, and a register for a parameter or a local, `in xN`;
- a protocol for interactive outcomes: `Result`, `match`, and `?` do this
  work;
- staged specialization (`comptime`, `where`) and conditional compilation
  (`#if`, `#target`): the build selects the target;
- floating point, also as an `asm` line, and `switch`. The
  [SIMD lines](/docs/assembly/#simd-lines) of `asm` hold integers;
- explicit uninitialized storage;
- a block that runs at each exit of a scope, as `defer` does in Go:
  an [`undo`](/docs/options/#undo) block runs only before a return of
  `.None`, and a return of `.Some` keeps what the function took.

## How Wyst grows

[Vale](/docs/vale/) is an ARM64 operating system written in Wyst. Its kernel, drivers,
network stack, and web engine guide the design of the language. A new
feature must meet a current or planned need in Vale.

I make the language and compiler decisions. Coding agents write the
implementation. I use compiler tests and fuzzing to check the result.
The kernel checks build the same image twice, compare the two files
byte for byte, and boot Vale on QEMU.
