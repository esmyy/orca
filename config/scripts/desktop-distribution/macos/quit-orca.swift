// Quit packaged Orca before opening a local build that shares its profile.
import AppKit

let bundleID = "com.stablyai.orca"
let running = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID)
for app in running where !app.isTerminated {
  print("Quitting \(app.bundleURL?.path ?? "Orca")…")
  if !app.terminate() && !app.isTerminated {
    fputs("Orca declined to quit. The new build was not opened.\n", stderr)
    exit(1)
  }
}

// AppKit updates termination state as the main run loop advances.
let deadline = Date().addingTimeInterval(30)
while running.contains(where: { !$0.isTerminated }) {
  if Date() >= deadline {
    fputs("Orca is still running after 30 seconds. The new build was not opened.\n", stderr)
    exit(1)
  }
  RunLoop.main.run(until: Date().addingTimeInterval(0.1))
}
