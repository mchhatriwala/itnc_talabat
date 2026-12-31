CREATE DATABASE IF NOT EXISTS ajdb
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE ajdb;

-- Drop child tables first to avoid foreign key constraint errors
DROP TABLE IF EXISTS followup, profile_update, matchmaking, matchmaking_status, candidate, member, mumin, _jamaat;

CREATE TABLE _jamaat (
  jamaat_id        SMALLINT UNSIGNED PRIMARY KEY,
  jamaat           VARCHAR(50),
  jamiyat          VARCHAR(50)
);

CREATE TABLE mumin (
  ITS              INT UNSIGNED PRIMARY KEY,
  name_en          VARCHAR(50),
  name_ar          VARCHAR(50),
  age              SMALLINT UNSIGNED,
  gender           BIT(1),
  height           SMALLINT UNSIGNED,
  marital_status   VARCHAR(20),
  jamaat_id        SMALLINT UNSIGNED,
  address          VARCHAR(500),
  watan            VARCHAR(50),
  phone            VARCHAR(20),
  email            VARCHAR(50),
  whatsapp         VARCHAR(20),
  last_synced_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  date_created     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (jamaat_id) REFERENCES _jamaat(jamaat_id)
);

CREATE TABLE member (
  ITS              INT UNSIGNED PRIMARY KEY,
  role             VARCHAR(30)  NOT NULL,
  is_active        BIT(1),
  candidate_count  INT UNSIGNED DEFAULT 0,
  password_hash    VARCHAR(255) NOT NULL,
  date_created     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ITS) REFERENCES mumin(ITS)
);

CREATE TABLE candidate (
  ITS                 INT UNSIGNED PRIMARY KEY,
  member_ITS          INT UNSIGNED,
  registered_byITS    INT UNSIGNED,
  reg_status          TINYINT UNSIGNED NOT NULL DEFAULT 0,
  mm_status           VARCHAR(20) NOT NULL DEFAULT 'Available' CHECK (mm_status IN ('Available', 'Not Available')),
  branch              VARCHAR(20),
  darajah             SMALLINT UNSIGNED,
  mother_name         VARCHAR(50),
  qualification       TEXT,
  about               TEXT,
  hobbies             TEXT,
  spouse_preferences  TEXT,
  parents_view        TEXT,
  date_created        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ITS)        REFERENCES mumin(ITS),
  FOREIGN KEY (member_ITS) REFERENCES member(ITS),
  FOREIGN KEY (registered_byITS) REFERENCES member(ITS)
);

CREATE TABLE matchmaking_status (
  id      TINYINT UNSIGNED PRIMARY KEY,
  status  VARCHAR(50) NOT NULL
);

INSERT INTO matchmaking_status (id, status) VALUES
  (1, 'Available'),
  (2, 'Shortlisted'),
  (3, 'Pending Meeting Request'),
  (4, 'Meeting Request Accepted'),
  (5, 'Nisbat Done');

CREATE TABLE matchmaking (
  matchmaking_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  from_candidate_ITS INT UNSIGNED NOT NULL,
  from_member_ITS    INT UNSIGNED,
  to_candidate_ITS   INT UNSIGNED NOT NULL,
  to_member_ITS      INT UNSIGNED,
  matchmaking_status TINYINT UNSIGNED NOT NULL,
  date_created       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (from_candidate_ITS) REFERENCES candidate(ITS),
  FOREIGN KEY (from_member_ITS)    REFERENCES member(ITS),
  FOREIGN KEY (to_candidate_ITS)   REFERENCES candidate(ITS),
  FOREIGN KEY (to_member_ITS)      REFERENCES member(ITS),
  FOREIGN KEY (matchmaking_status) REFERENCES matchmaking_status(id),
  CHECK (from_candidate_ITS <> to_candidate_ITS),
  CHECK (matchmaking_status BETWEEN 1 AND 5)
);

CREATE TABLE profile_update (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  date_created        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  candidate_ITS       INT UNSIGNED NOT NULL,
  member_ITS          INT UNSIGNED,
  updated_byITS    INT UNSIGNED,
  changes_made        JSON         NOT NULL,
  FOREIGN KEY (candidate_ITS) REFERENCES candidate(ITS) ON DELETE CASCADE,
  FOREIGN KEY (member_ITS)    REFERENCES member(ITS)    ON DELETE SET NULL,
  FOREIGN KEY (updated_byITS) REFERENCES member(ITS)
);

CREATE TABLE followup (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  changes_madebyITS   INT UNSIGNED,
  candidate_ITS       INT UNSIGNED NOT NULL,
  conversation        TEXT,
  communication       VARCHAR(20),
  new_challenge       TEXT,
  mindset             TEXT,
  preferred_ITS          INT UNSIGNED,
  date_created        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (changes_madebyITS) REFERENCES member(ITS),
  FOREIGN KEY (candidate_ITS) REFERENCES candidate(ITS)
);

-- Trigger to automatically log updates on the candidate table
DELIMITER //

CREATE TRIGGER trg_candidate_after_update
AFTER UPDATE ON candidate
FOR EACH ROW
BEGIN
    DECLARE diff JSON DEFAULT JSON_OBJECT();

    IF NOT (OLD.member_ITS <=> NEW.member_ITS) THEN
        SET diff = JSON_SET(diff, '$.member_ITS', JSON_OBJECT('old', OLD.member_ITS, 'new', NEW.member_ITS));
    END IF;

    IF NOT (OLD.mm_status <=> NEW.mm_status) THEN
        SET diff = JSON_SET(diff, '$.mm_status', JSON_OBJECT('old', OLD.mm_status, 'new', NEW.mm_status));
    END IF;

    IF NOT (OLD.branch <=> NEW.branch) THEN
        SET diff = JSON_SET(diff, '$.branch', JSON_OBJECT('old', OLD.branch, 'new', NEW.branch));
    END IF;

    IF NOT (OLD.darajah <=> NEW.darajah) THEN
        SET diff = JSON_SET(diff, '$.darajah', JSON_OBJECT('old', OLD.darajah, 'new', NEW.darajah));
    END IF;

    IF NOT (OLD.mother_name <=> NEW.mother_name) THEN
        SET diff = JSON_SET(diff, '$.mother_name', JSON_OBJECT('old', OLD.mother_name, 'new', NEW.mother_name));
    END IF;

    IF NOT (OLD.qualification <=> NEW.qualification) THEN
        SET diff = JSON_SET(diff, '$.qualification', JSON_OBJECT('old', OLD.qualification, 'new', NEW.qualification));
    END IF;

    IF NOT (OLD.about <=> NEW.about) THEN
        SET diff = JSON_SET(diff, '$.about', JSON_OBJECT('old', OLD.about, 'new', NEW.about));
    END IF;

    IF NOT (OLD.hobbies <=> NEW.hobbies) THEN
        SET diff = JSON_SET(diff, '$.hobbies', JSON_OBJECT('old', OLD.hobbies, 'new', NEW.hobbies));
    END IF;

    IF NOT (OLD.spouse_preferences <=> NEW.spouse_preferences) THEN
        SET diff = JSON_SET(diff, '$.spouse_preferences', JSON_OBJECT('old', OLD.spouse_preferences, 'new', NEW.spouse_preferences));
    END IF;

    IF NOT (OLD.parents_view <=> NEW.parents_view) THEN
        SET diff = JSON_SET(diff, '$.parents_view', JSON_OBJECT('old', OLD.parents_view, 'new', NEW.parents_view));
    END IF;

    IF JSON_LENGTH(diff) > 0 THEN
        INSERT INTO profile_update (candidate_ITS, member_ITS, updated_byITS, changes_made)
        VALUES (NEW.ITS, NEW.member_ITS, @updated_byITS, diff);
    END IF;
END//

DELIMITER ;
