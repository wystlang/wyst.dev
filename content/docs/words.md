---
title: Keywords and builtins
summary: Each reserved word, builtin name, attribute, and positional word, and what exists now.
---

The 21 keywords are reserved. No other word is reserved, but a
declaration, an import, a parameter, and a local cannot take a builtin
name. A field and an argument can.

## Keywords

| Keyword | Meaning | Now |
| --- | --- | --- |
| `import` | Imports a module. | yes |
| `pub` | Exports a declaration. | functions, constants, constant tables, plain and `#[bits]` structs, enums, and system registers |
| `fn` | Declares a function. | yes, without methods and type parameters |
| `struct` | Declares a struct. | plain, `#[register_map]`, and `#[bits]` structs |
| `enum` | Declares an enum. | with a backing type and a tag for each variant: the type of a bit field, a module constant, a module variable, a parameter, a local, a result, a field of a plain struct, and the value of `Some`; an enum with values, such as `Row(u64) = 5`, of each of these but a bit field |
| `interface` | Declares an interface: a set of methods. A type implements it by having the methods. | no |
| `const` | Declares a constant or a local. | yes |
| `var` | Declares a variable. | module variables, and locals of `bool`, `u8` to `u64`, `i8` to `i64`, a `#[bits]` struct, an enum, an address, an `Option`, a slice, and a struct value |
| `if` | Runs a block when a condition is true. | yes |
| `else` | The other block of `if`, or the block of an unwrap. | yes |
| `for` | The one loop. | `for {}`, `for c {}`, `for i in a ..< b {}`, `for i in a ..= b {}`, `for x in "text" {}`, and `for x in s {}` of a slice or of the address of an array |
| `break` | Leaves a loop. | yes |
| `continue` | Starts the next pass of a loop. | yes |
| `return` | Leaves a function. | yes |
| `match` | Selects a block by the value or the variant of a value. | on an unsigned integer, an enum, an enum with values, an `Option`, and a `Result`, as a statement and as a value; a pattern in `.V(p)`, `.Some(p)`, `.Ok(p)`, and `.Err(p)` is a new local or `_` |
| `goto` | Jumps to a label. | no |
| `mut` | A parameter mode, also marked at the call site. | no |
| `xfer` | A parameter mode that takes ownership, also marked at the call site. | yes, on a parameter of a linear type |
| `linear` | A type whose values the declaring module must consume. | only on a `#[bits]` struct |
| `asm` | An assembly block. | yes |
| `undo` | The block of a `const` that runs before each later return of `.None`. | yes, in a function with an `Option` result |

## Builtin names

| Name | Meaning | Now |
| --- | --- | --- |
| `bool`, `u8`, `u16`, `u32`, `u64` | Value types. | yes |
| `i8`, `i16`, `i32`, `i64` | The signed integers of 8, 16, 32, and 64 bits, value types. | yes |
| `string` | A string value. | as the type of a parameter, a local `const`, a result, an `if` or `match` value, a module constant, an element or a field of a constant table, and the value of `.Some`; not as a local `var` that is not in an `Option`, a module variable, or another field |
| `never` | The type of a function that does not return. | yes |
| `Option` | A value or no value: `.Some(v)` and `.None`. | as a function result, a parameter, a local `const` or `var`, a module constant, and an `asm` output, in memory and a module variable of a `bool`, an integer, an enum, a `#[bits]` struct, or an address, and in memory of a plain struct that is a value; not as a module constant of an address, a slice, or a plain struct, as a module variable of a plain struct, or in memory of a `string` or of a plain struct that is not a value |
| `Result` | A value or an error: `.Ok(v)` and `.Err(e)`. | as a function result, a parameter, and a local `const`; not in memory, or as a local `var`, a module variable, or a module constant |
| `true`, `false` | The values of `bool`. | yes |
| `len` | The length of a slice or of a `string`, a `u64`. | yes |
| `size_of` | The size of a type in bytes. | for `u8` to `u64`, `i8` to `i64`, an enum, an `Option` in memory, a plain struct, a `#[bits]` struct, and an array of them |
| `align_of` | The alignment of a type in bytes. | no |
| `field_offset` | The offset of a field of a plain struct. | yes |
| `static_assert` | Checks a constant condition. | yes |
| `trap` | Stops the program with `brk #0`. | yes |
| `load`, `store` | Read and write the integer at an address. | yes |
| `widen`, `truncate` | Convert an integer to a wider or a narrower type. | yes |
| `bitcast` | Makes an address from a `u64`, an `iN` from the `uN` of the same width, and the reverse, a `#[bits]` struct from its backing type, and the integer of a register snapshot. In `R.write(bitcast(v))`, stores a whole value. | yes |

## Attributes

| Attribute | On | Meaning |
| --- | --- | --- |
| `#[naked]` | `fn` | No prologue and no epilogue. |
| `#[el2]` | `fn` | Runs at EL2, and the compiler checks it for EL2. |
| `#[inline]` | `fn` | Copied into each caller. |
| `#[section(.name)]` | `fn` | Puts the code in a section of the layout. |
| `#[register_map]` | `struct` | The registers of a device. |
| `#[bits]` | `struct` | The named bits of an integer. |
| `#[packed]` | `struct` | A plain struct with no padding. |
| `#[mmio(address)]` | `const` | A device at a physical address. |
| `#[mmio(address, stride)]` | `const` | An array of devices. |
| `#[sysreg]` | `const` | A system register of the A64 tables. |
| `#[sysreg(S3_5_C15_C1_3, el2)]` | `const` | An implementation-defined system register, by its encoding and the lowest EL that can access it. |
| `#[vector_table]` | `const` | The EL1 exception vector table. |
| `#[file("path")]` | `const` | The bytes of a file as the value of a `string` or `[N]u8` constant. |
| `#[big_endian]` | field, register | Bytes in big-endian order. |
| `#[below(n)]` | field | A limit: a load traps on a value that is not below `n`. |
| `#[most(f)]` | field | An order: a load of the struct traps when the field is more than the field `f`. |

Attribute names are not reserved.

## Positional words

These words have a meaning only in one position, and they are ordinary
names elsewhere:

- `in`: in `for x in`, in `name in xN` of an `asm` input, and in
  `name: T in xN` of a parameter or a local, which is not implemented now;
- `at`: the offset of a register or the bits of a field;
- `readonly`, `writeonly`, `readwrite`: the access kind of a register;
- `scratch`: in `scratch name` of an `asm` block, which gives the block a
  register of its own, as [Scratch registers](/docs/assembly/#scratch-registers)
  gives.

The layout file has its own words: `entry`, `region`, `section`,
`functions`, `symbol`, `stack`, `at`, `size`, `in`, `after`, `align`,
`start`, `end`, `readonly`, `readwrite`, `code`, `rodata`, `data`, `bss`,
and `u64`. See [Layout files](/docs/layout-files/).
