import * as fs from 'fs';
import * as path from 'path';
import { ImportResolver } from '../src/analyzer/importResolver';
import { Program } from '../src/analyzer/program';
import { ConfigOptions } from '../src/common/configOptions';
import { NullConsole } from '../src/common/console';
import { FullAccessHost } from '../src/common/fullAccessHost';
import { RealTempFile, createFromRealFileSystem } from '../src/common/realFileSystem';
import { createServiceProvider } from '../src/common/serviceProviderExtensions';
import { Uri } from '../src/common/uri/uri';
import { UriEx } from '../src/common/uri/uriUtils';

const testCode = `
from dataclasses import dataclass
from typing import Union
from test2 import IntPair

@dataclass
class MyClass:
    pass

def main():
    x = IntPair(1, 2)
`;

const testDir = path.join(__dirname, 'test_imports');
const testFile = path.join(testDir, 'test_import.py');

if (!fs.existsSync(testDir)) {
    fs.mkdirSync(testDir, { recursive: true });
}
fs.writeFileSync(testFile, testCode);

console.log('=== Test: pyright getModuleSymbolTable() for imports ===\n');

const configOptions = new ConfigOptions(Uri.empty());
configOptions.internalTestMode = true;

const tempFile = new RealTempFile();
const fileSystem = createFromRealFileSystem(tempFile);
const serviceProvider = createServiceProvider(fileSystem, new NullConsole(), tempFile);
const importResolver = new ImportResolver(serviceProvider, configOptions, new FullAccessHost(serviceProvider));

const program = new Program(importResolver, configOptions, serviceProvider);
const fileUri = UriEx.file(testFile);
program.setTrackedFiles([fileUri]);
program.analyze();

const sourceFile = program.getSourceFile(fileUri);
if (!sourceFile) {
    console.error('Source file not found');
    process.exit(1);
}

const symbolTable = sourceFile.getModuleSymbolTable();
if (!symbolTable) {
    console.error('Symbol table not found');
    process.exit(1);
}

console.log('All symbols in module:\n');
for (const [name, symbol] of symbolTable) {
    const declarations = symbol.getDeclarations();
    
    console.log(`Symbol: "${name}"`);
    for (const decl of declarations) {
        console.log(`  Declaration type: ${decl.type}`);
        console.log(`  File: ${decl.uri.getFilePath()}`);
        console.log(`  Line: ${decl.range.start.line + 1}`);
        if (decl.type === 8) { // DeclarationType.Alias = 8
            console.log(`  -> This is an import alias!`);
        }
    }
    console.log('');
}

console.log('\n=== Import-specific symbols (DeclarationType.Alias) ===\n');
for (const [name, symbol] of symbolTable) {
    const declarations = symbol.getDeclarations();
    for (const decl of declarations) {
        if (decl.type === 8) { // DeclarationType.Alias = 8
            console.log(`Import: "${name}" from line ${decl.range.start.line + 1}`);
        }
    }
}

program.dispose();
serviceProvider.dispose();

fs.unlinkSync(testFile);
fs.rmdirSync(testDir);
