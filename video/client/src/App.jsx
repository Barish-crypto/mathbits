const { useState } = React;

function App() {
  const [status, setStatus] = useState("idle");
  const [jobId, setJobId] = useState(null);
  const [caption, setCaption] = useState("");
  const [fileName, setFileName] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    const input = document.getElementById("media-input");
    Array.from(input.files).forEach((f) => fd.append("media", f));
    fd.append("caption", caption);
    fd.append("duration", "30");
    setStatus("uploading");
    const r = await fetch("/api/jobs", { method: "POST", body: fd });
    const j = await r.json();
    setJobId(j.jobId);
    setStatus("queued");
  };

  return React.createElement(
    "div",
    { style: { maxWidth: 480, margin: "2rem auto", fontFamily: "sans-serif" } },
    [
      React.createElement("h1", null, "TikTok Reel Generator"),
      React.createElement(
        "form",
        { onSubmit: submit },
        [
          React.createElement("p", null, [
            React.createElement("label", null, "Upload clips/images"),
            React.createElement("br"),
            React.createElement("input", { id: "media-input", type: "file", multiple: true, onChange: (e) => setFileName(e.target.files.length + " files") }),
          ]),
          React.createElement("p", null, fileName),
          React.createElement("p", null, [
            React.createElement("label", null, "Caption text"),
            React.createElement("br"),
            React.createElement("input", { value: caption, onChange: (e) => setCaption(e.target.value), style: { width: "100%" } }),
          ]),
          React.createElement("button", { type: "submit" }, "Generate Reel"),
        ]
      ),
      React.createElement("p", null, "Status: " + status),
      jobId && React.createElement("p", null, "Job ID: " + jobId),
    ]
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(React.createElement(App));
