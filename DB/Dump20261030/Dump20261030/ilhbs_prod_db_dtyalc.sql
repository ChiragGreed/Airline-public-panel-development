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
-- Table structure for table `dtyalc`
--

DROP TABLE IF EXISTS `dtyalc`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `dtyalc` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `grppid` bigint unsigned NOT NULL COMMENT 'group uniqid',
  `sftpid` bigint unsigned NOT NULL COMMENT 'shift uniqid',
  `trmlid` bigint unsigned NOT NULL COMMENT 'terminal uniqid',
  `lctnid` bigint unsigned DEFAULT NULL COMMENT 'location uniqid',
  `userid` bigint unsigned NOT NULL COMMENT 'assigned user',
  `ondate` date NOT NULL,
  `strtat` timestamp NULL DEFAULT NULL COMMENT 'duty started at',
  `fnshat` timestamp NULL DEFAULT NULL COMMENT 'duty finished at',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` tinyint unsigned NOT NULL DEFAULT '0',
  `islve` tinyint NOT NULL DEFAULT '0' COMMENT 'Is On Leave 0=>no, 1=>yes',
  `isaed` tinyint NOT NULL DEFAULT '0' COMMENT 'Is Additional Extra Duty 0=>no, 1=>yes',
  `cretby` bigint unsigned NOT NULL DEFAULT '1',
  `mdfyby` bigint unsigned NOT NULL DEFAULT '1',
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  KEY `dtyalc_grppid_foreign` (`grppid`),
  KEY `dtyalc_sftpid_foreign` (`sftpid`),
  KEY `dtyalc_trmlid_foreign` (`trmlid`),
  KEY `dtyalc_cretby_foreign` (`cretby`),
  KEY `dtyalc_mdfyby_foreign` (`mdfyby`),
  KEY `dtyalc_lctnid_foreign` (`lctnid`),
  KEY `dtyalc_userid_foreign` (`userid`),
  CONSTRAINT `dtyalc_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `dtyalc_grppid_foreign` FOREIGN KEY (`grppid`) REFERENCES `grptab` (`uniqid`),
  CONSTRAINT `dtyalc_lctnid_foreign` FOREIGN KEY (`lctnid`) REFERENCES `lcntab` (`uniqid`),
  CONSTRAINT `dtyalc_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `dtyalc_sftpid_foreign` FOREIGN KEY (`sftpid`) REFERENCES `sfttab` (`uniqid`),
  CONSTRAINT `dtyalc_trmlid_foreign` FOREIGN KEY (`trmlid`) REFERENCES `termnl` (`uniqid`),
  CONSTRAINT `dtyalc_userid_foreign` FOREIGN KEY (`userid`) REFERENCES `usrtab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=469646 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:22
