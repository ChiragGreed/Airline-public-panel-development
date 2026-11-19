-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `arch_vrdata`
--

DROP TABLE IF EXISTS `arch_vrdata`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `arch_vrdata` (
  `arch_id` int NOT NULL AUTO_INCREMENT,
  `uniqid` bigint unsigned DEFAULT NULL,
  `bagtag` bigint unsigned NOT NULL COMMENT 'bagtag',
  `airstf` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'airline staff name',
  `airpon` bigint NOT NULL COMMENT 'Airline staff Phone number',
  `airsgn` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Airline signature url',
  `paxpon` bigint NOT NULL COMMENT 'Passenger Phone number',
  `paxsgn` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Passenger signature url',
  `hndove` tinyint DEFAULT NULL COMMENT 'handover',
  `dispsd` tinyint DEFAULT NULL COMMENT 'disposed',
  `fromml` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Gate initiator email',
  `toemal` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Kiosk Email',
  `chckby` bigint unsigned NOT NULL,
  `usrlcn` bigint unsigned NOT NULL,
  `remark` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `status` tinyint NOT NULL DEFAULT '1',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `airsec` json DEFAULT NULL COMMENT 'Json data airline side',
  `inlsec` json DEFAULT NULL COMMENT 'Json data insline side',
  `airuid` bigint NOT NULL COMMENT 'Airline Userid Initiated By',
  `airlcn` bigint NOT NULL COMMENT 'Airline Location Id ',
  `consnt` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `consn1` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `consn2` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bclear` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `hndovr` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `dispos` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `sigure` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'passenger signature',
  `archive_cycle` int DEFAULT NULL,
  `arch_create_time` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`arch_id`),
  UNIQUE KEY `uniqid` (`uniqid`),
  KEY `idx_arch_vrdata_uniqid_bagtag_arch_id` (`uniqid`,`bagtag`,`arch_id`)
) ENGINE=InnoDB AUTO_INCREMENT=211032 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:10
