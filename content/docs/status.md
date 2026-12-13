---
title: Status
summary: What the compiler implements now, and the grammar that waits for a user.
---

Wyst grows mainly when its one user, a new kernel, needs a feature. Thus the
grammar has forms that the compiler does not implement now. The compiler
refuses such a form with an error that names the form and says "not
implemented now", such as ``error: `goto` is not implemented now``, and
these pages say "not implemented now" for it.
This page lists both sides.

## Implemented now

- Modules, imports with aliases, `pub` functions, constants, plain
  structs, and system registers.
- The value types `bool`, `u8`, `u16`, `u32`, `u64`, `i8`, `i16`, `i32`,
  and `i64`, and `never`.
- `string` parameters, local constants, results, `if` and `match` values,
  module constants, and elements and fields of constant tables, and
  `len(s)`, `@s[i]`, and the slices `@s[x ..< y]`, `@s[..< y]`, and
  `@s[x ..]` of a `string` local, parameter, constant, or literal, with a
  proof of the index and of the slice, which are read-only, and one copy
  of equal string literals in `.rodata`.
- Character literals, such as `'q'`, which are integer literals with the
  value of one byte.
- Module constants, `static_assert`, module variables, local constants,
  `=` and the compound assignments, such as `+=` and `<<=`, and `_ = v`,
  which drops a value.
- The operators `+`, `-`, `*`, `/` and `%` by a constant, `&`, `|`, `^`,
  `<<`, `>>`, unary `-`, `~`, `!`, `&&`, `||`, and the six comparisons.
  `==` and `!=` also compare two values of an enum, also with values, two
  addresses of one target type, and two `Option` values.
- Functions with up to 8 parameters in 8 registers, value, struct,
  `Option`, and `Result` results, `never`, and `#[inline]`. A struct
  value takes one register for each field, but a field that is a plain
  struct takes the registers of its own fields. A struct with no fields
  takes no register. A call result is an operand, an argument, or the value of an
  assignment.
- `if` with `else` and `else if`, `match` on an integer, an enum, or an
  enum with values, with `.V(v)` patterns, `if`
  and `match` as values, also of an `Option`, of a `Result`, of an
  enum with values, and of a struct value,
  `for` in five forms, with `..<` and `..=`
  ranges and over a slice or an array, `break`, `continue`, and `return`.
- `Option` results, parameters, local constants, and local `var`s of a
  value type, an enum, a `#[bits]` struct, an address, a slice, a
  `string`, or a struct value of at most 7 registers, module constants of
  an `Option` of a value type, an enum without values, a `#[bits]`
  struct, or a `string`, `Option` fields, other memory, and module
  variables of a `bool`, an integer, an enum without values, a `#[bits]`
  struct, or an address, `Option` fields and other memory of a struct
  value, with `load` and `store`, `else` unwrap, also as
  `return value else { ... }` and `var x = value else { ... }`, `?`, also
  as `var x = value?`, `undo` blocks, which run before each return of
  `.None`, `match` with `.Some(v)` and `.None`, also in one arm, `==` and
  `!=`, and the check that each path reads an `Option`.
- `Result<T, E>` results, parameters, and local constants, where `T` is a
  type that `Option` takes and `E` is an enum without values, with
  `.Ok(v)` and `.Err(e)`, `else` unwrap, `?`, which returns `.Err(e)` from
  a function with a `Result` result of the same error type, `match` with
  `.Ok(v)` and `.Err(e)`, and the check that each path reads a `Result`.
- Linear `#[bits]` structs and linear structs with no fields, which only
  the declaring module makes with a literal and consumes, `xfer`
  parameters, which take a linear value, parameters that lend it, and
  `undo` blocks that give it away. Each path gives a linear value away,
  also a path that ends at a call of a `never` function other than `trap`
  or in an `asm -> never` block.
- Plain structs, struct values and structs with no fields as the type of
  parameters, local constants, and results, local `var`s of struct
  values, struct values in an `Option`, in a `Result`, and in a field of
  a struct value, struct literals, field reads, `load` of a struct value,
  `size_of`, `field_offset`, address types, address constants, also `pub`,
  local `var`s of an address, address and slice results of `pub`
  functions, places, `load`, `store`,
  `store` of a struct literal with nested literals, struct values, and
  array literals, and of a struct value,
  `store` at an array of `load` of another array, which copies it, and of
  an array literal, also `[]`, which writes 0 in each element, `bitcast`,
  `widen`, and `truncate`.
- Read-only and writable addresses: `@T` and `@var T`, also of arrays and
  slices, in fields, and in an `Option`, the conversion of `@var` to `@`,
  read-only through each address that a read-only address reaches, and
  the checks that `store`, an `asm` line that stores, and `bitcast` to a
  `u64` take only an `@var`, and that a naked function, and a function
  with an `asm` block that does not return, take each address and slice
  parameter as `@var` and refuse a `string` parameter, each also in an
  `Option` or a `Result`.
- `bitcast` of a `u64` to an address, with the checks that a function makes
  only the address of a type of its module, that a function of `.el0`
  makes only the address of a register map of its module, and that the
  memory of an address constant is in no region of the layout.
- `bitcast` of an `@var` address of memory or of an `@var` slice to a
  `u64`, also as an `asm` input or an operand, and views: `bitcast` of an
  address or a slice as an address or a slice of another type that holds
  no address, with the access of its operand and the proof that the view
  is in the memory, and a view `@[]F` of the address of an array, with
  the length that the array gives.
- Addresses in memory: fields of plain structs and module variables of
  type `@T`, `@var T`, or an `Option` of one, where `T` is an integer or a
  plain struct, also the struct of the field, so the records of one struct
  make a list, with `load`, `store`, and assignments, `match`, `else`,
  `?`, `==`, and `!=` on an `Option` of an address.
- Constant tables of an array or a plain struct type, with array literals,
  also `[]`, and struct literals, `@c` of a table, and the check that no
  `store` writes through the address of a table, also in a function that
  takes it.
- `#[file("path")]` before a `string` module constant or a constant table
  of type `[N]u8`, which gives the bytes of a file below the root as its
  value.
- Slices `@[]T` as the type of parameters, local constants and variables,
  results, `if` values, and the value of `Some` and of `Ok`, `@a[x ..< y]`,
  `@a[..< y]`, and `@a[x ..]` of an array address or a slice, `len`,
  `@s[i]`, `for x in s`, and the check that no `store` writes through a
  slice of a table. A slice of a constant length `N`, such as
  `@a[x ..< x + N]`, is the address of an array `@[N]T` where the
  position takes one.
- `#[big_endian]` fields of plain structs and `#[big_endian]` registers.
- `#[below(n)]` fields of plain structs: a load traps on a value that is
  not below `n`, or runs its `else` block, and a store needs a proof of
  its value.
- `#[below(n)]` parameters, whose arguments need a proof that they are
  below `n`, and call cycles in which each call gives the parameter with
  a limit of the callee that of the caller plus a constant, which the
  stack check counts `n` times.
- `#[packed]` plain structs: no padding, the alignment 1, and one access
  for each `load` and `store` of a field.
- `bool` fields of plain structs and other memory of a `bool`: one byte,
  in which each value other than 0 is `true`.
- Index proofs from constants, masks and other operators, differences in
  order, the highest values of types, field widths, loads of fields with
  a limit, range loops, conditions, also of `for cond {}` and on a local
  `var` until an assignment, `match` arms, `if` and `match` values, calls,
  writes, and the first value and the assignments of a local `var`, the
  proofs of slices from bounds against a local and lowest values, and the
  lowest values of the lengths of slice results.
- Enums as the type of bit fields, constants, parameters, locals, local
  `var`s, results, and fields of plain structs, `pub` enums, enums with
  values as the type of parameters, locals, local `var`s, results, and
  memory, `#[bits]` structs as the type
  of constants, parameters, locals, local `var`s, results, and fields of
  plain structs, with field values at run time, which take only a value of
  the struct type, and `bitcast` of an integer or of another `#[bits]`
  struct of the backing type to one, register maps, `pub`
  register maps as the type of a device of another module, register banks, devices, arrays of devices,
  addresses of register maps as the type of parameters, locals, and
  results, with `@d`, `@d[i]`, and `bitcast`, and the register accesses
  at such an address,
  system registers, offsets and bit positions that the compiler computes,
  locals that keep a register snapshot, and `modify` of a register.
- Values that the code reads more than one time, computed one time, in
  the order of the source, also with a call or a register read: the
  address of a `load` of an `Option`, of an enum with values, or of a
  struct, as in `load(@column(slot).back)`, `len(f())`, `@f()[i]`, and a
  slice of the slice or the `string` of a call, `@a[1 ..][0]`, `bitcast`
  of such a slice, the field of the struct of a call, as in `f().x`, the
  register accesses at the address of a call, as in `f().R.read()`, and a
  call in the index of a device or of a bank, also a register read in an
  index of `modify`.
- Checked `asm` blocks, with inputs, address inputs whose memory
  operands name a path of fields, with the proof that each access is in
  the place that it names, the proof of the alignment of exclusive,
  atomic, load-acquire, and store-release lines, the checks that the
  address does not go out of the block, and the check that no line stores
  through the address of a table or of a byte of a string, or into a
  place that holds an address, outputs as values, `Option` outputs, and
  blocks that do not return, which an inline function cannot have.
- Naked functions with parameters, the check that a function that runs
  with no stack uses none, the check that each function that starts on a
  new stack fits in the `stack` of the layout, `#[el2]` functions, code
  addresses, the exception vector table, function sections, function
  symbols of a layout, the section of an inline function, which is the
  section of its module, the check
  that no call crosses the boundary of `.el0`, the checks that the entry
  of the layout, an entry of the vector table, and an `#[el2]` function
  are not in `.el0`, and semihosting.
- Implementation-defined system registers, by their encoding and the
  lowest EL that can access them.
- `wync build` and `wync fmt`.

## Not implemented now

These forms are in the grammar or the design. Each one enters mainly when the
kernel needs it:

| Form | Now |
| --- | --- |
| Labels and `goto` | Refused. |
| `match` on a value that is not a `uN`, an enum, an `Option`, or a `Result`, such as an `i32`, and a pattern in `.V(p)` other than a new local or `_`, such as `.Row(0)` | Refused. A `match` on a `uN`, an enum, also with values, an `Option`, or a `Result` works. Compare the value with `==`, as in `x == .Row(0)`, or give the value of `.V(v)` to a local, and compare it. |
| A range loop on signed values, such as `i32` values | Use a `for cond {}` loop on a local `var`. |
| A variant with a value as the left operand of `==` or `!=`, such as `.Some(v) == x` | Write `x == .Some(v)`. A variant without a value, such as `.None`, can be either operand. |
| A left operand without a type of its own, such as `widen(end(xfer v))`, that gives a linear value away or consumes it, as `_ = v` does, or that has a `?`, a `return`, a `break` or `continue` that leaves it, a call of a `never` function other than `trap`, or an `asm -> never` block, in a comparison, in the value of a `const` without a type, or as the start of a range | Give its value to a local with a type first, as in `const n: u32 = widen(end(xfer v))`. |
| A `match` value of a slice, also in a block of an `if` value | `return` the value in each block of a `match` statement. |
| `for x in` a slice or an array of a type other than a `bool`, an integer, an enum without values, a `#[bits]` struct, an address, or a `string`, such as a plain struct, an enum with values, or an `Option` | Use `for i in 0 ..< len(s)` and `@s[i]`. |
| A local `var` of a type other than `bool`, `u8` to `u64`, `i8` to `i64`, a `#[bits]` struct, an enum, an address, an `Option`, a slice, and a struct value, such as a `string` that is not in an `Option`, or a `Result` | Use a `const`, put the `string` in an `Option`, or unwrap the `Result` with `else`, `?`, or `match`. |
| A bound of a difference against a local, such as `len(s) - 1` against `len(s)` for `@s[len(s) - 1]` | Put the difference in a `const` local, and test it: `if at >= len(s) { return }`. |
| `?` inside an expression, such as `return f()?` | Use `const x = f()?`, then use `x`. |
| `undo` in a block of an `if` or `match` value | Declare the name in a block of an `if` or `match` statement, and `return` there. |
| A module constant of an `Option` of a plain struct or of an address, and an `Option` parameter of a naked function | Use a local `const`, or unwrap the `Option` with `else`, `?`, or `match`. |
| A module constant or variable of an `Option` with no type, such as `const copy = port` with an `Option` constant `port` | Give it the type, as in `const copy: Option<u16> = port`. |
| A value of an `Option` in a constant table, other than `.None` of an `Option` of an address | Refused. |
| `in xN` on a parameter or a local, such as `a: u64 in x0` | Use an `asm` input `name in xN = value`. |
| Named arguments of a function, such as `g(a = 1)` | Give the arguments in order. |
| `string` as the type of a local `var` that is not in an `Option`, and a `string` parameter of the entry, also in an `Option` or a `Result` | Use a local `const`, an `Option<string>` local `var`, a parameter of a function that a call starts, or a result. |
| A `string` in a module variable, in a struct that is not the type of a constant table, or at an address, such as `@string`, also in an `Option` | Refused. Only a constant table holds a `string` in memory. A record keeps the bytes of its text in an array, with their count. |
| A value of a struct that holds a `string`, such as `load(@names[0])` | Load each field. |
| A `Result` in memory, a local `var` and a module variable or constant of a `Result`, `==` and `!=` on a `Result`, an `Option` of a `Result`, a `Result` of an `Option`, of a `Result`, or of a linear type, a `Result` parameter of a naked function, and `undo` in a function with a `Result` result | Keep the `Result` in a local `const`, and unwrap it with `else`, `?`, or `match`. |
| `align_of` | Refused. |
| Methods, generics, and interfaces | Refused. |
| `mut`, a `linear` plain struct with fields, and a `linear` enum | Refused. |
| An `Option` local or parameter of a linear type, and a `match` on such an `Option` | Unwrap the `Option` at the call with `else` or `?`. |
| A local `var`, a module constant, and memory of a linear type | Keep the value in a local `const` or a parameter. |
| Devices and the vector table of another module, and `pub` on a device | A module uses only the `pub` functions, constants, plain structs, `#[bits]` structs, register maps, enums, and system registers, and `@m.f` of the `pub` functions of another module. |
| A plain struct with fields as a module variable, also in an `Option`, an `Option` in memory of a struct that is not a value, an `Option` of a struct whose value takes 8 registers, a value of a struct with a field of another type, such as an array, a struct value in a naked function, and `@` of a struct local or parameter | Use a local `const` or the address of the struct. |
| A local `var` or an `Option` of a struct with no fields, and an argument of it that is a call or an `if` or `match` value | Use a local `const`. |
| A value of a plain struct or of a `#[bits]` struct that is not `pub`, also of a struct with no fields and in an `Option`, as a parameter or a result of a `pub` function, and a `pub` constant or constant table of such a struct | Make the struct `pub`. |
| A field of a `pub` struct whose type is a plain struct or a `#[bits]` struct that is not `pub`, an array of one, or an `Option` of one | Make the struct of the field `pub`. |
| A parameter of a struct with no fields or of a linear type in a naked function | Refused. |
| A parameter of fewer than 64 bits of the entry or of a naked function: a `u8`, `u16`, or `u32`, an enum, or a `#[bits]` struct, and a parameter of the entry of a plain struct with such a field, of an `Option` of such a type, or of an enum with such a value of a variant | Take a `u64`, and narrow it, such as with `truncate`, in a function that is not naked. |
| A field of a plain struct of another type, such as a slice | A field is `bool`, `u8` to `u64`, `i8` to `i64`, an enum, a plain struct, a `#[bits]` struct, an address of an integer or of a plain struct, an `Option` of one of these other than an enum with values or a plain struct that is not a value, or an array of them. |
| A struct value literal with a call or a register read that names the fields in another order than the declaration, `store` of a value other than a literal at a struct with a field of another type, such as an array, and a literal of `store` of a struct or of an array of more than 4096 bytes, other than `[]` | Name the fields in the order of the declaration, and store a literal. |
| A constant table with a value of more than 65536 bytes | Give the bytes of a table of type `[N]u8` in a file, as [Files of data](/docs/constants-and-variables/#files-of-data) gives. |
| `load` of a struct with a field of another type, and `load` of a struct with no fields | Load each field. `{}` is the value of a struct with no fields. |
| An address in memory or in a module variable of a target other than an integer or a plain struct, such as `@bool` or `@[4]u64`, also in an `Option`, an address variable whose first value is not `bitcast` of a `u64` constant, a variable of an `Option` of an address whose first value is not `.None`, and a value of a struct with an address field | Hold the address of a plain struct with that field, or keep a `u64`, and make the address with `bitcast` at each use, in the module that declares the struct. |
| An address, a slice, or an `Option` of an address as the result of a `pub` function, and a `pub` address constant, of a target other than an integer, a `pub` struct, or an array of one of these | Make the struct `pub`, or give the address from a function that is not `pub`. |
| An address constant whose value is not `bitcast` of a `u64` constant, such as `@own.lines` or the view `bitcast(@own.lines)` | Refused. |
| `@` of a local, or of a module variable or a module constant that is not an address or a constant table | Refused. |
| `@T` for another `T`, such as `@@bool` or `@[2][2]u8` | `T` is `bool`, `u8` to `u64`, `i8` to `i64`, an enum, a plain struct, a `#[bits]` struct, an address of an integer or of a plain struct, an `Option` of one of these other than an enum with values or a plain struct that is not a value, or an array of them. |
| `bitcast` of a `u8`, `u16`, or `u32` to a type of another width, such as a `u64` or an address | Make a `u64` with `widen` first. |
| Arrays as values: parameters, locals, and variables, a literal such as `[1, 2]` other than the value of a constant table, of `store` at an array, or of an array field in a literal of `store`, and `load` of an array other than the value of `store` at an array | An array is only the target of an address, an array of devices, or a constant table. |
| A start of a slice that is not a constant or a local, such as `@a[x + 1 ..]` | Put the start in a local. |
| A view `@[]F` of an address that is not the address of an array, such as `@[]u8` of a `@Note` | View the address as an array, such as `@[12]u8`, and take a view or a slice of the array. |
| A view `@[]F` of a slice whose length needs more than one shift or one division, such as `@[]u16` of a slice of 3-byte structs, and a view of a slice, or as a slice, of a struct with no fields | Refused. |
| A slice parameter of a naked function and a slice of arrays, such as `@[][4]u8` | Refused. |
| A device as a parameter, such as `gic: Gic` | Take the address of the device, `gic: @Gic`, and give it `@gic`. |
| The address of a register map as a module constant, a module variable, a local `var`, or an `Option`, and the address of a register map that is not `pub` as the result of a `pub` function | Put the address in a local `const` or a parameter, and make the register map `pub`. |
| A limit on a signed field, such as an `i64` field, a big-endian field with a limit, and a limit on a parameter of the entry or of a naked function | Refused. A limit is on a field of `u8` to `u64`, or of an array of one, or on a parameter of `u8` to `u64` of a function that a call starts. |
| A `#[bits]` struct as a module variable | Use the backing type, such as `u64`. To read a field, give `bitcast` of the value to a local of the struct type. |
| A variant with two or more values, a value of a variant of type `i8`, `i16`, or `i32`, a module variable of an enum type, and an enum with values as a module constant, a value in a constant table, or the value of `Some` | Refused. A parameter, a local, a result, and a field of a plain struct can have an enum type, also with values, and the value of `Some` an enum without values. |
| An enum without a backing type, a variant without a tag, and a tag other than an integer literal | Give the backing type `uN` and an integer literal tag for each variant. |
| A `scratch` output, operand types such as `a: u64 in x0 = v`, an output in a named register, and more than one output of an `asm` block | Refused. |
