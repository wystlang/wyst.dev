---
title: Compiler status
summary: Availability of wync, supported features, and workarounds for current limits.
---

## Availability

There is no public download of `wync`. Its source is in the private
`wystlang/wyst` repository. The public [website repository](https://github.com/wystlang/wyst.dev)
contains the site, documentation, and examples.

- Read [Hello, world!](/docs/hello-world/#how-it-works) and inspect the
  [machine code](/docs/code-generation/#an-example) without installing anything.
- With access to `wystlang/wyst`, you can [build wync](/docs/installation/)
  and [run the example](/docs/hello-world/#build-and-run) on QEMU.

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
  Declare [local arrays](/docs/constants-and-variables/#local-arrays) in the
  stack frame of a function.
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

The [grammar](/docs/syntax/) and design include forms that the compiler
does not implement now. For these forms, the compiler names the feature,
as in `error: a type parameter is not implemented now`.

| Form | Now |
| --- | --- |
| `for x in` a slice or an array of an enum with values or of an `Option` | Use `for i in 0 ..< len(s)` and `@s[i]`. |
| A local `var` of a type other than `bool`, `u8` to `u64`, `i8` to `i64`, a `#[bits]` struct, an enum, an address, an `Option`, a slice, a struct value, and an array, such as a `string` that is not in an `Option`, or a `Result` | Use a `const`, put the `string` in an `Option`, or unwrap the `Result` with `else`, `?`, or `match`. |
| A bound of a remainder against a local, such as `x % len(s)` against `len(s)` for `@s[x % len(s)]` | Put the remainder in a `const` local, and test it: `if at >= len(s) { return }`. |
| A proof of an array index `x` from a test `x < n` when `n` is a module variable, when a value of `n` needs another such test, or when a local `var` or a module variable gets the value of `x`, and from `x <= n`, as [Tests against a parameter](/docs/index-proofs/#tests-against-a-parameter) gives | Compare `x` or `n` with a constant: `if x >= 8 { return }`. |
| A first value of a local array, such as `var a: [2]u8 = [1, 2]` | The array starts as 0. Write it with `store`. |
| `lend` before an `Option` or a `Result` of an address or of a slice | Unwrap it, and give the address to a `lend` parameter. |
| `?` inside an expression, such as `return f()?` | Use `const x = f()?`, then use `x`. |
| A module constant of an `Option` of a plain struct or of an address | Use a local `const`, or unwrap the `Option` with `else`, `?`, or `match`. |
| A module constant or variable of an `Option` with no type, such as `const copy = port` with an `Option` constant `port` | Give it the type, as in `const copy: Option<u16> = port`. |
| A value of an `Option` in a constant table, other than `.None` of an `Option` of an address | Refused. |
| `string` as the type of a local `var` that is not in an `Option`, and a `string` parameter of the entry, also in an `Option` or a `Result` | Use a local `const`, an `Option<string>` local `var`, a parameter of a function that a call starts, or a result. |
| A `string` in a module variable, in a struct that is not the type of a constant table, or at an address, such as `@string`, also in an `Option` | Refused. Only a constant table holds a `string` in memory. A record keeps the bytes of its text in an array, with their count. |
| A value of a struct that holds a `string`, such as `load(@names[0])` | Load each field. |
| A `Result` in memory, a local `var` and a module variable or constant of a `Result`, `==` and `!=` on a `Result`, an `Option` of a `Result`, a `Result` of an `Option`, of a `Result`, or of a linear type, a `Result` parameter of a naked function, and `undo` in a function with a `Result` result | Keep the `Result` in a local `const`, and unwrap it with `else`, `?`, or `match`. |
| Type parameters, and type arguments of a declared type | Refused. |
| A parameter of an `Option` of a linear type without `xfer` | Take the `Option` with `xfer`, or unwrap it and lend its value. |
| A linear type in memory without an `Option`, an `Option` in memory of a linear struct with no fields, and a module variable, a local array, and a constant table of a linear type | Keep an `Option` of the type in a plain struct at an address, as [Linear values in memory](/docs/functions/#linear-values-in-memory) gives. |
| A constant of a variant whose value is an address, also in a constant table or as the first value of a module variable | Use a variant without an address, and assign or store the address. |
| A variant whose value is a slice, an `Option` of an address, or an address of another type, such as `@bool` | Use an address of an integer or of a plain struct, and a variant without a value for "none". |
| Devices and vector tables of another module, and `pub` on a device | A module uses only the `pub` functions, constants, plain structs, `#[bits]` structs, register maps, enums, and system registers, and `@m.f` of the `pub` functions of another module. |
| A plain struct with fields as a module variable, also in an `Option`, an `Option` in memory of a struct that is not a value, an `Option` of a struct whose value takes 8 registers, a value of a struct with a field of another type, such as an array, and `@` of a struct local or parameter | Use a local `const` or the address of the struct. |
| A parameter of fewer than 64 bits of the entry or of a naked function: a `u8`, `u16`, or `u32`, an enum, or a `#[bits]` struct, and a parameter of the entry of a plain struct with such a field, of an `Option` of such a type, or of an enum with such a value of a variant | Take a `u64`, and narrow it, such as with `truncate`, in a function that is not naked. |
| A field of a plain struct of another type, such as a slice | A field is `bool`, `u8` to `u64`, `i8` to `i64`, an enum, a plain struct, a `#[bits]` struct, an address of an integer or of a plain struct, an `Option` of one of these other than a plain struct that is not a value, or an array of them. |
| `store` of a value other than a literal at a struct with a field of another type, such as an array, and a literal of `store` of a struct or of an array of more than 4096 bytes, other than `{}` and `[]` | Store a literal. For a struct of more than 4096 bytes, store `{}`, and then each field. |
| A constant table with a value of more than 65536 bytes | Give the bytes of a table of type `[N]u8` in a file, as [Files of data](/docs/constants-and-variables/#files-of-data) gives. |
| `load` of a struct with a field of another type | Load each field. |
| A value of a struct with an address field | Use the address of the struct, and load each field. |
| An address in a constant table of a layout symbol other than the start of a `code` or `rodata` section, or of a target other than a plain struct of the module of the table, such as `@[64]u8` | Declare a struct with the array as a field, and use the start of the section, as [Section addresses](/docs/layout-files/#section-addresses) gives. |
| `@` of a local, or of a module variable or a module constant that is not an address or a constant table | Refused. |
| `@T` for another `T`, such as `@@bool` or `@[2][2]u8` | `T` is `bool`, `u8` to `u64`, `i8` to `i64`, an enum, a plain struct, a `#[bits]` struct, an address of an integer or of a plain struct, an `Option` of one of these other than a plain struct that is not a value, or an array of them. |
| `bitcast` of a `u8`, `u16`, or `u32` to a type of another width, such as a `u64` or an address | Make a `u64` with `widen` first. |
| Arrays as values: parameters, locals, and variables, a literal such as `[1, 2]` other than the value of a constant table, of `store` at an array, or of an array field in a literal of `store`, and `load` of an array other than the value of `store` at an array | An array is only the target of an address, an array of devices, or a constant table. |
| A view `@[]F` of an address that is not the address of an array, such as `@[]u8` of a `@Note` | View the address as an array, such as `@[12]u8`, and take a view or a slice of the array. |
| A device as a parameter, such as `gic: Gic` | Take the address of the device, `gic: @Gic`, and give it `@gic`. |
| The address of a register map as a module variable or in an `Option` | Put the address in a local `const` or a parameter. |
| An order of a signed field, such as `#[most(f)]` before an `i64` field, and an `Option` in memory of a struct with an [order of two fields](/docs/structs/#order-of-two-fields) | Use an unsigned field. Keep a `bool` field in place of the `Option`. |
| A limit on an `Option<iN>` field, such as an `Option<i64>`, a limit on an array of `Option`, a `load` of an `Option` field with a limit in a naked function, and a limit on a parameter of the entry or of a naked function | Refused. A limit is on a field of `u8` to `u64`, of an array of one, or of an `Option` of one, or on a parameter of `u8` to `u64` of a function that a call starts. |
| A `Result` of an enum with values | Refused. |
