import React from "react";
import styles from "./ProblemTable.module.css";

export const ProblemTableColgroup: React.FC = () => (
  <colgroup>
    <col className={styles.colStatus} />
    <col className={styles.colProblem} />
    <col className={styles.colTopics} />
    <col className={styles.colLabs} />
    <col className={styles.colRevision} />
    <col className={styles.colNotes} />
    <col className={styles.colOpen} />
  </colgroup>
);

export const ProblemTableHead: React.FC = () => (
  <thead>
    <tr>
      <th>Status</th>
      <th>Problem</th>
      <th>Topics</th>
      <th>Lab Dates</th>
      <th className={styles.thCenter}>Revision</th>
      <th className={styles.thCenter}>Notes</th>
      <th className={styles.thRight}>Open</th>
    </tr>
  </thead>
);
