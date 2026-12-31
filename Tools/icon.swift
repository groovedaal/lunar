// Draws an icon as a 1024 PNG. Usage: swift Tools/icon.swift Assets/icon.svg Assets/icon.png
import AppKit

let paths = CommandLine.arguments
guard paths.count == 3, let drawing = NSImage(contentsOfFile: paths[1]),
      let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)
else { print("Usage: swift Tools/icon.swift <in.svg> <out.png>"); exit(1) }
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
drawing.draw(in: NSRect(x: 0, y: 0, width: 1024, height: 1024))
NSGraphicsContext.current!.flushGraphics()
try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: paths[2]))
