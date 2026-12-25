---
title: Status
summary: What the compiler supports and how to work around current limits.
---

The [grammar](/docs/syntax/) includes forms that the compiler does not
implement yet. For these forms, the compiler names the feature and says
"not implemented now", as in ``error: `goto` is not implemented now``.
See [Not implemented now](#not-implemented-now) for alternatives.

## Implemented now

Look up a [keyword, builtin or attribute](/docs/words/) to see where you
can use it. The language tour gives the rules and examples.

- Organize code in [modules](/docs/modules/). Declare
  [constants, tables and variables](/docs/constants-and-variables/).
  See [values](/docs/values/) and [operators](/docs/operators/) for expressions.
- Write [functions](/docs/functions/) with [branches and loops](/docs/control-flow/).
  Handle [`Option` and `Result`](/docs/options/) and track
  [linear values](/docs/functions/#linear-values).
- Define [plain structs](/docs/structs/) or [enums and bit structs](/docs/enums-and-bit-structs/).
  Read and write memory with [addresses and slices](/docs/addresses/).
  Use [index proofs](/docs/index-proofs/) to keep accesses in bounds.
- Access [devices and register banks](/docs/registers/) and
  [system registers](/docs/system-registers/). Write [checked assembly](/docs/assembly/)
  and set up [boot, stacks and exception handlers](/docs/boot-and-exceptions/).
- [Build](/docs/compiler/) and [format](/docs/formatting/) a program.
  See [layout files](/docs/layout-files/), [code generation](/docs/code-generation/)
  and [ELF output](/docs/elf-output/) for the image and its instructions.

You can [repeat lines of assembly](/docs/assembly/#repeated-lines) with
constant bounds. The compiler emits these three instructions with
immediates 1, 2 and 3.

```wyst
fn calls() {
  asm {
    for i in 1 ..< 4 {
      svc #i
    }
  }
}
```

[Character literals](/docs/values/#characters) hold one to eight bytes.
The first byte is the most significant.

```wyst
const clock_key: u32 = 'CLKM'

static_assert(clock_key == 0x434c_4b4d)
```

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
| A proof of an array index `x` from a test `x < n` when `n` is a module variable, when a value of `n` needs another such test, or when a local `var` or a module variable gets the value of `x`, and from `x <= n`, as [Tests against a parameter](/docs/index-proofs/#tests-against-a-parameter) gives | Compare `x` or `n` with a constant: `if x >= 8 { return }`. |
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
| A local `var`, a module constant or variable, and memory of a linear type | Keep the value in a local `const` or a parameter. |
| Devices and the vector table of another module, and `pub` on a device | A module uses only the `pub` functions, constants, plain structs, `#[bits]` structs, register maps, enums, and system registers, and `@m.f` of the `pub` functions of another module. |
| A plain struct with fields as a module variable, also in an `Option`, an `Option` in memory of a struct that is not a value, an `Option` of a struct whose value takes 8 registers, a value of a struct with a field of another type, such as an array, a struct value in a naked function, and `@` of a struct local or parameter | Use a local `const` or the address of the struct. |
| A local `var` or an `Option` of a struct with no fields, and an argument of it that is a call or an `if` or `match` value | Use a local `const`. |
| A value of a plain struct or of a `#[bits]` struct that is not `pub`, also of a struct with no fields and in an `Option`, as a parameter or a result of a `pub` function, and a `pub` constant or constant table of such a struct | Make the struct `pub`. |
| A field of a `pub` struct whose type is a plain struct or a `#[bits]` struct that is not `pub`, an array of one, or an `Option` of one | Make the struct of the field `pub`. |
| A parameter of a struct with no fields or of a linear type in a naked function | Refused. |
| A parameter of fewer than 64 bits of the entry or of a naked function: a `u8`, `u16`, or `u32`, an enum, or a `#[bits]` struct, and a parameter of the entry of a plain struct with such a field, of an `Option` of such a type, or of an enum with such a value of a variant | Take a `u64`, and narrow it, such as with `truncate`, in a function that is not naked. |
| A field of a plain struct of another type, such as a slice | A field is `bool`, `u8` to `u64`, `i8` to `i64`, an enum, a plain struct, a `#[bits]` struct, an address of an integer or of a plain struct, an `Option` of one of these other than a plain struct that is not a value, or an array of them. |
| A struct value literal with a call or a register read that names the fields in another order than the declaration, `store` of a value other than a literal at a struct with a field of another type, such as an array, and a literal of `store` of a struct or of an array of more than 4096 bytes, other than `{}` and `[]` | Name the fields in the order of the declaration, and store a literal. For a struct of more than 4096 bytes, store `{}`, and then each field. |
| A constant table with a value of more than 65536 bytes | Give the bytes of a table of type `[N]u8` in a file, as [Files of data](/docs/constants-and-variables/#files-of-data) gives. |
| `load` of a struct with a field of another type, and `load` of a struct with no fields | Load each field. `{}` is the value of a struct with no fields. |
| An address in memory or in a module variable of a target other than an integer or a plain struct, such as `@bool` or `@[4]u64`, also in an `Option`, an address variable whose first value is not `bitcast` of a `u64` constant, a variable of an `Option` of an address whose first value is not `.None`, and a value of a struct with an address field | Hold the address of a plain struct with that field, or keep a `u64`, and make the address with `bitcast` at each use, in the module that declares the struct. |
| An address, a slice, or an `Option` of an address as the result of a `pub` function, and a `pub` address constant, of a target other than an integer, a `pub` struct, or an array of one of these | Make the struct `pub`, or give the address from a function that is not `pub`. |
| An address in a constant table of a layout symbol other than the start of a `code` or `rodata` section, or of a target other than a plain struct of the module of the table, such as `@[64]u8` | Declare a struct with the array as a field, and use the start of the section, as [Section addresses](/docs/layout-files/#section-addresses) gives. |
| An address constant whose value is not `bitcast` of a `u64` constant, such as `@own.lines` or the view `bitcast(@own.lines)` | Refused. |
| `@` of a local, or of a module variable or a module constant that is not an address or a constant table | Refused. |
| `@T` for another `T`, such as `@@bool` or `@[2][2]u8` | `T` is `bool`, `u8` to `u64`, `i8` to `i64`, an enum, a plain struct, a `#[bits]` struct, an address of an integer or of a plain struct, an `Option` of one of these other than a plain struct that is not a value, or an array of them. |
| `bitcast` of a `u8`, `u16`, or `u32` to a type of another width, such as a `u64` or an address | Make a `u64` with `widen` first. |
| Arrays as values: parameters, locals, and variables, a literal such as `[1, 2]` other than the value of a constant table, of `store` at an array, or of an array field in a literal of `store`, and `load` of an array other than the value of `store` at an array | An array is only the target of an address, an array of devices, or a constant table. |
| A start of a slice that is not a constant or a local, such as `@a[x + 1 ..]` | Put the start in a local. |
| A view `@[]F` of an address that is not the address of an array, such as `@[]u8` of a `@Note` | View the address as an array, such as `@[12]u8`, and take a view or a slice of the array. |
| A view `@[]F` of a slice whose length needs more than one shift or one division, such as `@[]u16` of a slice of 3-byte structs, and a view of a slice, or as a slice, of a struct with no fields | Refused. |
| A slice parameter of a naked function and a slice of arrays, such as `@[][4]u8` | Refused. |
| A device as a parameter, such as `gic: Gic` | Take the address of the device, `gic: @Gic`, and give it `@gic`. |
| The address of a register map as a module constant, a module variable, a local `var`, or an `Option`, and the address of a register map that is not `pub` as the result of a `pub` function | Put the address in a local `const` or a parameter, and make the register map `pub`. |
| An order of a signed field, such as `#[most(f)]` before an `i64` field, and an `Option` in memory of a struct with an [order of two fields](/docs/structs/#order-of-two-fields) | Use an unsigned field. Keep a `bool` field in place of the `Option`. |
| A limit on a signed field, such as an `i64` or an `Option<i64>` field, a limit on an array of `Option`, a `load` of an `Option` field with a limit in a naked function, and a limit on a parameter of the entry or of a naked function | Refused. A limit is on a field of `u8` to `u64`, of an array of one, or of an `Option` of one, or on a parameter of `u8` to `u64` of a function that a call starts. |
| A variant with two or more values, and a `Result` of an enum with values | Refused. |
| An enum without a backing type, a variant without a tag, and a tag other than an integer literal | Give the backing type `uN` and an integer literal tag for each variant. |
| A `scratch` output, operand types such as `a: u64 in x0 = v`, an output in a named register, and more than one output of an `asm` block | Refused. |
