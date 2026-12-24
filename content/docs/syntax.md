---
title: Syntax
summary: The grammar of Wyst on one page.
---

This page gives the full grammar of Wyst. The grammar has some forms that
the compiler does not implement now, such as `goto` and `interface`.
[Status](/docs/status/) lists them. The pages of the
[Language tour](/docs/modules/) give the meaning of each form.

The grammar is a parsing expression grammar: `/` is an ordered choice,
`?` is optional, `*` is zero or more, and `+` is one or more.

## Words

Only the [21 keywords](/docs/words/#keywords) are reserved.
A declaration, import, parameter or local cannot take a
[builtin name](/docs/words/#builtin-names). Fields and arguments can. `_`
alone discards and is never a name: a parameter or a loop variable `_`
gets no name, `_ = e` drops a value or consumes a linear one, a read of
`_` is an error, and a declaration, an import, or a local cannot be `_`.
Attribute names, register names, register access kinds, and assembly
operand kinds are ordinary names. `in` and `at` have a meaning only in the
positions below.

## Lexical forms

```text
Name     <- [A-Za-z_] [A-Za-z0-9_]*     // not a keyword; '_' alone discards
VName    <- Name / [0-9] [0-9_]* [A-Za-z] [A-Za-z0-9_]*   // a variant name, such as 16K
Integer  <- [0-9] [0-9_]*
          / '0x' '_'* [0-9A-Fa-f] [0-9A-Fa-f_]*
          / '0b' '_'* [01] [01_]*
          / "'" (char / '\' [nrt0\\'] / '\x' hex hex)+ "'"  // one to eight bytes
String   <- '"' (char / '\' [nrt0\\"] / '\x' hex hex)* '"'
Comment  <- '//' to the end of the line
Register <- an A64 register name from the A64 tables
List(A)  <- A (',' A)* ','?
```

There is no `;`. A newline ends a statement or a body entry, but not after
a binary operator, `,`, `.`, `(`, `[`, or `{`. A newline directly inside
`(...)` or `[...]` has no effect. In a `{...}` body, `,` also ends an
entry. `<` and `>` around type arguments are not operators. Where type
arguments close, the first `>` of `>>`, `>=`, or `>>=` closes them, and the
rest of the token follows.

A character literal gives an integer. It holds one to eight bytes.
Each character gives its UTF-8 bytes. Each escape gives one byte.
Use the escapes of a string, with `\'` in place of `\"`. The first
byte is the most significant, so `'gP14'` gives `0x6750_3134`.

```wyst
const key: u32 = 'gP14'

static_assert(key == 0x6750_3134)
```

A token of digits and then a letter, such as `16K`, is a variant name. It
is valid only after `.` and as a variant of an enum.

In an `asm` block, `for` at the start of an instruction opens a repeated
group, and the head of the group uses the tokens of Wyst. An instruction
starts at the start of a line, after a `{` that opens the block or a
group, or after the `}` of a group. It ends at the end of its line or at
a `}` outside a comment and a register list. A `//` starts a comment. A
`{` in an instruction starts a register list, such as `{ v0.4s, v1.4s }`,
which a `}` of the same line ends. Outside a comment or a list, `}` ends
the group or the block.

For example, this [group](/docs/assembly/#repeated-lines) gives two
instructions.

```wyst
fn pause() {
  asm {
    for i in 0 ..< 2 {
      yield
    }
  }
}
```

## Files and declarations

```text
File       <- Import* Item*
Import     <- 'import' Name? Path
Path       <- Name ('.' Name)*
Item       <- Attrs* 'pub'? (Fn / Struct / Enum / Interface / Const / Var)
            / 'static_assert' '(' Expr ')'
Attrs      <- '#[' List(Name ('(' List(Expr) ')')?) ']'

Fn         <- 'fn' (Name '.')? Name TypeParams? Params ('->' Type)? Block
TypeParams <- '<' List(Name (':' Path)?) '>'
Params     <- '(' List(Param)? ')'
Param      <- Name ':' ('mut' / 'xfer')? Type ('in' Register)?

Struct     <- 'linear'? 'struct' Name TypeParams? (':' Type)? '{' Field* '}'
Field      <- Attrs* Name ':' ('[' Expr ']')? Name Type 'at' Expr ('{' Bits* '}')?   // register map
            / Bits                                                                // #[bits]
            / Attrs* Name ':' Type
Bits       <- Attrs* Name ':' Type 'at' Expr ('..=' Expr)? ('=' Expr)?
Enum       <- 'linear'? 'enum' Name TypeParams? (':' Type)? '{' Variant* '}'
Variant    <- VName ('(' List(Type) ')')? ('=' Expr)?
Interface  <- 'interface' Name '{' ('fn' Name Params ('->' Type)?)* '}'
Const      <- 'const' Name (':' Type)? ('=' Expr)?
            / 'const' Name ':' Name Type '{' Bits* '}'          // #[sysreg]
Var        <- 'var' Name (':' Type)? '=' Expr
```

A file is a module. An item that starts with the builtin name
`static_assert` checks a constant and declares nothing. The register map
form of `Field` is valid only in a `#[register_map] struct`; its second
name is `readonly`, `writeonly`, or `readwrite`, and a `[N]` before it
declares a bank of N registers. The `Bits` form of
`Field` and the `:` type of a struct are valid only in a `#[bits] struct`.
Only a plain struct can be [`#[packed]`](/docs/structs/#packed-structs).
An attribute before a field can only be `#[big_endian]`, `#[below(n)]`, or
`#[most(f)]`, as [Structs](/docs/structs/#big-endian-fields),
[Fields with a limit](/docs/structs/#fields-with-a-limit), and
[Order of two fields](/docs/structs/#order-of-two-fields) give, and one
before a register can only be `#[big_endian]`, as
[Registers and devices](/docs/registers/#big-endian-registers) gives. An
attribute before a bit field is an error.
Only a `#[mmio(address)]`, `#[sysreg]`, or
[`#[file("path")]`](/docs/constants-and-variables/#files-of-data) `const`
has no initializer.

## Types

```text
Type <- '@' 'var'? '[' ']' Type             // slice
      / '@' 'var'? Type                     // address
      / '[' Expr ']' Type                   // array
      / Path ('<' List(Type) '>')?
```

`var` after `@` makes a writable address, and an address without `var`
is read-only, as
[Read-only addresses](/docs/addresses/#read-only-addresses) gives.

## Statements

```text
Block   <- '{' Stmt* '}'
Stmt    <- (Name ':')? (Bind / If / For / Match / Jump / Assign
                        / Expr ('else' Block)?)
Bind    <- 'const' Name (':' Type ('in' Register)?)? '=' Expr 'undo' Block
         / ('const' / 'var') Name (':' Type ('in' Register)?)? '=' Expr
           ('else' Block)?
If      <- 'if' Expr Block ('else' (If / Block))?
For     <- 'for' (Name 'in' Expr (('..<' / '..=') Expr)? / Expr)? Block
Match   <- 'match' Expr '{' (List(Pattern) Block)* '}'
Pattern <- '.' VName ('(' List(Pattern) ')')? / Integer / Name
Jump    <- 'break' / 'continue' / 'return' Expr? / 'goto' Name
Assign  <- Expr ('=' / '+=' / '-=' / '*=' / '/=' / '%=' / '&=' / '|='
                 / '^=' / '<<=' / '>>=') Expr
```

## Expressions

```text
Expr    <- Unary (BinOp Unary)*
Unary   <- ('-' / '!' / '~' / '@' / 'xfer')* Postfix
Postfix <- Primary ('.' Name / Call / '[' Expr ']' / Slice / '?')*
Call    <- '(' List((Name '=')? 'mut'? Expr)? ')'
Slice   <- '[' Expr? '..<' Expr ']' / '[' Expr '..' ']'
Primary <- Integer / String / Name / '.' VName / '(' Expr ')'
         / '{' (Name '=' Expr)* '}' / '[' List(Expr)? ']'
         / If / Match / Asm

Asm     <- 'asm' ('(' List(AsmArg) ')')? ('->' AsmOut)? '{' AsmItem* '}'
AsmItem <- 'for' Name 'in' Expr '..<' Expr '{' AsmItem* '}' / line
AsmArg  <- 'scratch'? Name (':' Type)? ('in' Register)? ('=' Expr)?
AsmOut  <- AsmArg / '(' List(AsmArg) ')'
```

[Operators](/docs/operators/#precedence) gives the precedence of `BinOp`.
`.V` names a variant of the type that the context expects. `{f = v}` builds
a value of the type that the context expects, or gives the entries of a
vector table. A struct literal cannot be the direct condition of `if`,
`for`, or `match`. `xfer v` gives the linear local or parameter `v` to an
`xfer` parameter, to `.Some`, to `return`, to `_ =`, or to the end of a
block of a value, as [Linear values](/docs/functions/#linear-values) gives.

## Limits

Expressions, unary operands, blocks, and types nest at most 128 levels
deep. The tree of an expression is at most 128 levels high: an operator, a
field, an index, a call, a `?`, an `asm` block, and a struct literal are
each one level above their parts. The compiler recurses for each level, so
the limit keeps deep input from overflowing its stack.
