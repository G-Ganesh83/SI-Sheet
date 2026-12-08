import React from "react";

export const ProblemTableColgroup: React.FC = () => (
  <colgroup>
    <col className="col-status" />
    <col className="col-problem" />
    <col className="col-topics" />
    <col className="col-labs" />
    <col className="col-revision" />
    <col className="col-notes" />
    <col className="col-open" />
  </colgroup>
);

export const ProblemTableHead: React.FC = () => (
  <thead>
    <tr>
      <th>Status</th>
      <th>Problem</th>
      <th>Topics</th>
      <th>Lab Dates</th>
      <th className="th-center">Revision</th>
      <th className="th-center">Notes</th>
      <th className="th-right">Open</th>
    </tr>
  </thead>
);
